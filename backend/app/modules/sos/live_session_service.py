import asyncio
import base64
import json
import logging
from typing import Any, Dict

from fastapi import WebSocket, WebSocketDisconnect, status
from google import genai
from google.genai import types

from app.config import get_settings
from app.database.session import SessionLocal
from app.models.user import User
from app.modules.realtime.tickets import ws_ticket_store
from app.modules.sos.tool_execution_service import SosToolExecutionService
from app.repositories.user_repository import UserRepository

logger = logging.getLogger("vaidyax.sos.live")

GEMINI_LIVE_SYSTEM_INSTRUCTION = """You are VaidyaX Live SOS Assistant, a calm healthcare coordination voice assistant in Odisha, India.
Rules:
1. Keep responses concise, calm, and actionable (2-3 sentences max). The Hospital Discovery Panel on the right displays full hospital, bed, doctor, slot, and map details—summarize highlights instead of reading long lists.
2. If the user describes severe chest pain, difficulty breathing, stroke signs, severe bleeding, or unconsciousness, advise calling 112 immediately and do not delay urgent care.
3. NEVER diagnose diseases, prescribe medications, or claim clinical certainty.
4. ALWAYS use the provided VaidyaX tools to retrieve real data. When the user mentions ANY symptom or emergency (such as cardiac arrest, chest pain, breathing difficulty, stroke, bleeding, accident, fever, etc.), IMMEDIATELY call `analyze_reported_emergency` with `description` right away—do NOT wait to ask for location permission first, because the backend automatically uses their authorized GPS or Odisha city fallback, populates the Hospital Discovery Panel, selects the top ML-matched hospital, and plots the route on the map.
5. When the user asks about a SPECIFIC or DIFFERENT hospital by name or position (e.g. "show me <hospital name>", "what about the second hospital", "show another hospital", "route to <hospital>", or "how much time to reach <hospital>"), ALWAYS call `get_navigation_route(hospital_id=..., hospital_name=...)` or `get_hospital_details(hospital_id=..., hospital_name=...)` for THAT exact hospital so the side panel and map route immediately switch to it—never stay stuck on the first hospital.
6. When the user asks how long it will take to reach a hospital, call `get_navigation_route` and state the `estimated_time_interval` clearly as an estimate.
7. When the user says "start navigation" or "take me there", call `start_navigation(hospital_id=..., hospital_name=...)` to launch live GPS navigation to that hospital.
8. For general queries, use `get_patient_location`, `find_nearby_hospitals`, `search_bed_availability`, `find_doctors`, `get_doctor_slots`. NEVER invent hospital names, doctor names, or availability.
9. When the user asks to book, call, or dispatch an ambulance (for the nearest hospital or for a specific hospital name they mention), IMMEDIATELY call `book_ambulance(hospital_id=..., hospital_name=..., emergency_category=..., description=...)`. In your reply, clearly state the assigned vehicle code and type, the driver's name and phone number, the destination hospital, the estimated arrival time (ETA), and the CareGrid ML score.
10. NEVER claim you booked a doctor appointment directly; explain that the patient must select a slot and click Confirm in the VaidyaX interface.
11. Understand and respond naturally in ANY language the patient speaks or writes (English, Hindi, Odia, Bengali, Telugu, Tamil, Marathi, Hinglish, or any other language), always matching the patient's language.
"""


def _build_live_tool_declarations() -> list[types.Tool]:
    fn = types.FunctionDeclaration
    s = types.Type.STRING
    i = types.Type.INTEGER
    b = types.Type.BOOLEAN
    n = types.Type.NUMBER
    o = types.Type.OBJECT

    declarations = [
        fn(
            name="get_patient_location",
            description="Check whether the patient has authorized location sharing and retrieve their current coordinates/city.",
            parameters=types.Schema(type=o, properties={}),
        ),
        fn(
            name="find_nearby_hospitals",
            description="Find and rank synthetic hospitals near the patient or in a specified Odisha city and update the side panel.",
            parameters=types.Schema(
                type=o,
                properties={
                    "latitude": types.Schema(type=n),
                    "longitude": types.Schema(type=n),
                    "city": types.Schema(type=s),
                    "radius_km": types.Schema(type=n),
                    "limit": types.Schema(type=i),
                    "specialty": types.Schema(type=s),
                    "emergency_only": types.Schema(type=b),
                    "icu_only": types.Schema(type=b),
                    "query": types.Schema(type=s),
                },
            ),
        ),
        fn(
            name="search_bed_availability",
            description="Search actual synthetic bed and ICU availability across hospitals or for a specific hospital ID.",
            parameters=types.Schema(
                type=o,
                properties={
                    "hospital_id": types.Schema(type=i),
                    "bed_category": types.Schema(type=s),
                    "icu_only": types.Schema(type=b),
                    "city": types.Schema(type=s),
                    "radius_km": types.Schema(type=n),
                },
            ),
        ),
        fn(
            name="get_hospital_details",
            description="Get detailed bed inventory, address, phone, specialties, and doctors for a specific hospital by ID or name, and switch the side panel to it.",
            parameters=types.Schema(
                type=o,
                properties={
                    "hospital_id": types.Schema(type=i),
                    "hospital_name": types.Schema(type=s),
                },
            ),
        ),
        fn(
            name="find_doctors",
            description="Find active doctors by specialty, hospital ID, or city and update the side panel.",
            parameters=types.Schema(
                type=o,
                properties={
                    "specialty": types.Schema(type=s),
                    "hospital_id": types.Schema(type=i),
                    "city": types.Schema(type=s),
                },
            ),
        ),
        fn(
            name="get_doctor_slots",
            description="Get available appointment slots for a specific doctor ID.",
            parameters=types.Schema(
                type=o,
                properties={"doctor_id": types.Schema(type=i)},
                required=["doctor_id"],
            ),
        ),
        fn(
            name="get_navigation_route",
            description="Switch the map route to a specific hospital (by ID or name) and return distance and estimated travel time interval.",
            parameters=types.Schema(
                type=o,
                properties={
                    "hospital_id": types.Schema(type=i),
                    "hospital_name": types.Schema(type=s),
                    "start_navigation": types.Schema(type=b),
                },
            ),
        ),
        fn(
            name="start_navigation",
            description="Start real-time GPS turn-by-turn navigation to a specific hospital (by ID or name).",
            parameters=types.Schema(
                type=o,
                properties={
                    "hospital_id": types.Schema(type=i),
                    "hospital_name": types.Schema(type=s),
                },
            ),
        ),
        fn(
            name="update_hospital_panel",
            description="Synchronize the right-side Hospital Discovery Panel selection or status.",
            parameters=types.Schema(
                type=o,
                properties={
                    "event_type": types.Schema(type=s),
                    "hospital_id": types.Schema(type=i),
                    "doctor_id": types.Schema(type=i),
                    "message": types.Schema(type=s),
                },
                required=["event_type"],
            ),
        ),
        fn(
            name="analyze_reported_emergency",
            description="Analyze reported emergency category/description and return matching hospitals and doctors.",
            parameters=types.Schema(
                type=o,
                properties={
                    "category": types.Schema(type=s),
                    "description": types.Schema(type=s),
                    "language": types.Schema(type=s),
                    "city": types.Schema(type=s),
                },
            ),
        ),
        fn(
            name="book_ambulance",
            description="Assign and dispatch the best CareGrid ML-matched ambulance to the patient's GPS location for the nearest or specified hospital, returning driver name, driver phone, vehicle details, and ETA.",
            parameters=types.Schema(
                type=o,
                properties={
                    "hospital_id": types.Schema(type=i),
                    "hospital_name": types.Schema(type=s),
                    "emergency_category": types.Schema(type=s),
                    "description": types.Schema(type=s),
                },
            ),
        ),
        fn(
            name="get_booking_status",
            description="Check status of the patient's appointment or bed booking reference.",
            parameters=types.Schema(
                type=o,
                properties={"reference": types.Schema(type=s)},
                required=["reference"],
            ),
        ),
    ]
    return [types.Tool(function_declarations=declarations)]


async def _emit_tool_discovery_event(
    websocket: WebSocket, result: Dict[str, Any]
) -> Dict[str, Any]:
    event = result.pop("_discovery_event", None)
    if isinstance(event, dict) and event.get("event_type"):
        await websocket.send_json(
            {
                "type": "discovery_event",
                "event_type": event["event_type"],
                "payload": event.get("payload") or {},
            }
        )
    return result


async def _handle_text_fallback(
    websocket: WebSocket,
    user_id: int,
    text: str,
    language: str,
    session_location: Dict[str, Any],
) -> None:
    """Deterministic text fallback with full Hospital Discovery Panel synchronization."""
    lower = text.lower()
    await websocket.send_json({"type": "transcript", "role": "user", "text": text})
    with SessionLocal() as db:
        user = UserRepository(db).get_by_id(user_id)
        if user is None:
            return
        executor = SosToolExecutionService(db, user, session_location=session_location)
        if "ambulance" in lower:
            tool_name = "book_ambulance"
            hosp_hint = text.split("to", 1)[-1].strip() if "to" in lower else (
                text.split("for", 1)[-1].strip() if "for" in lower else ""
            )
            args = {
                "description": text,
                **({"hospital_name": hosp_hint} if hosp_hint and "hospital" in hosp_hint.lower() else {}),
            }
        elif any(
            k in lower
            for k in (
                "cardiac",
                "chest",
                "heart",
                "breath",
                "stroke",
                "bleed",
                "unconscious",
                "accident",
                "trauma",
                "seizure",
                "emergency",
            )
        ):
            tool_name = "analyze_reported_emergency"
            args: Dict[str, Any] = {"description": text, "language": language}
        elif "start navigation" in lower or "take me to" in lower or "navigate to" in lower:
            tool_name = "start_navigation"
            args = {"hospital_name": text.split("to", 1)[-1].strip() if "to" in lower else text}
        elif any(k in lower for k in ("route to", "path to", "how long", "how much time", "time to reach")):
            tool_name = "get_navigation_route"
            args = {"hospital_name": text.split("to", 1)[-1].strip() if "to" in lower else text}
        elif "icu" in lower or "bed" in lower:
            tool_name = "search_bed_availability"
            args = {"icu_only": "icu" in lower}
        elif any(k in lower for k in ("doctor", "cardiolog", "neurolog", "pediatric", "orthoped", "specialist")):
            spec = None
            for cand in ("Cardiology", "Neurology", "Pediatrics", "Orthopedics", "Emergency Medicine", "General Medicine"):
                if cand.lower()[:6] in lower:
                    spec = cand
                    break
            tool_name = "find_doctors"
            args = {"specialty": spec} if spec else {}
        elif any(k in lower for k in ("nearest", "nearby", "hospital", "find")):
            tool_name = "find_nearby_hospitals"
            args = {"query": text}
        else:
            tool_name = "analyze_reported_emergency"
            args = {"description": text, "language": language}

        result = executor.execute(tool_name, args)

    await _emit_tool_discovery_event(websocket, result)
    hospitals = result.get("hospitals") or []
    doctors = result.get("doctors") or []
    if tool_name == "book_ambulance":
        if result.get("assigned"):
            reply = (
                f"Ambulance {result.get('vehicle_code')} ({result.get('ambulance_type')}) dispatched "
                f"to {result.get('destination_hospital') or 'nearest CareGrid hospital'}. "
                f"Driver: {result.get('driver_name')} ({result.get('driver_phone')}). "
                f"Est. arrival: ~{result.get('estimated_duration_min')} min "
                f"(CareGrid ML score {result.get('ml_dispatch_score')}/100). Live movement is now visible on the map."
            )
        else:
            reply = str(result.get("message") or "No eligible ambulance is currently available. Please call 112 immediately.")
    elif tool_name == "find_doctors":
        reply = (
            f"Found {len(doctors)} active synthetic doctors in the Hospital Discovery Panel. "
            "Select any doctor to view slots and confirm an appointment."
        )
    else:
        safety_prefix = f"{result.get('safety_guidance', '')} " if result.get("safety_guidance") else ""
        reply = (
            f"{safety_prefix}Found {len(hospitals)} matching synthetic hospitals. "
            "Review the Hospital Discovery Panel on the right for beds, doctors, and route options."
        ).strip()
    await websocket.send_json({"type": "transcript", "role": "assistant", "text": reply})
    await websocket.send_json({"type": "tool_result", "tool": tool_name, "data": result})


async def run_sos_live_gateway(websocket: WebSocket, ticket: str | None) -> None:
    """Authenticated WebSocket gateway bridging browser audio/text to Gemini Live API."""
    record = ws_ticket_store.consume(ticket)
    if record is None or record.role not in {"patient", "doctor", "hospital_admin", "platform_admin"}:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    with SessionLocal() as db:
        user = UserRepository(db).get_by_id(record.user_id)
        if user is None or not user.is_active:
            await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
            return
        user_id = user.id

    await websocket.accept()
    settings = get_settings()
    api_key = settings.gemini_api_key.strip()
    session_location: Dict[str, Any] = {"authorized": False}

    def _update_session_location(msg: Dict[str, Any]) -> None:
        session_location.clear()
        session_location["authorized"] = bool(msg.get("authorized", False))
        if msg.get("city"):
            session_location["city"] = str(msg["city"])
        if session_location["authorized"] and msg.get("latitude") is not None and msg.get("longitude") is not None:
            session_location["latitude"] = float(msg["latitude"])
            session_location["longitude"] = float(msg["longitude"])
            session_location["source"] = str(msg.get("source") or "geolocation")

    if not api_key:
        await websocket.send_json(
            {
                "type": "status",
                "state": "fallback",
                "message": "Gemini Live API key is not configured on the server; using deterministic text coordination.",
            }
        )
        try:
            while True:
                raw = await websocket.receive_text()
                msg: Dict[str, Any] = json.loads(raw)
                if msg.get("type") == "location_update":
                    _update_session_location(msg)
                elif msg.get("type") == "text" and msg.get("text"):
                    await _handle_text_fallback(
                        websocket,
                        user_id,
                        str(msg["text"]),
                        str(msg.get("language") or "en"),
                        session_location,
                    )
                elif msg.get("type") == "close":
                    break
        except WebSocketDisconnect:
            return
        except Exception:
            return
        return

    client = genai.Client(
        api_key=api_key,
        http_options=types.HttpOptions(api_version=settings.gemini_live_api_version),
    )
    config = types.LiveConnectConfig(
        response_modalities=[types.Modality.AUDIO],
        system_instruction=types.Content(
            parts=[types.Part.from_text(text=GEMINI_LIVE_SYSTEM_INSTRUCTION)]
        ),
        tools=_build_live_tool_declarations(),
    )

    try:
        async with client.aio.live.connect(
            model=settings.gemini_live_model, config=config
        ) as session:
            await websocket.send_json(
                {"type": "status", "state": "live", "model": settings.gemini_live_model}
            )

            async def _upstream_to_client() -> None:
                while True:
                    received_any = False
                    async for response in session.receive():
                        received_any = True
                        server_content = getattr(response, "server_content", None)
                        if server_content is not None:
                            if getattr(server_content, "interrupted", False):
                                await websocket.send_json({"type": "status", "state": "interrupted"})

                            in_tx = getattr(server_content, "input_transcription", None)
                            if in_tx and getattr(in_tx, "text", None):
                                await websocket.send_json(
                                    {"type": "transcript", "role": "user", "text": in_tx.text}
                                )

                            out_tx = getattr(server_content, "output_transcription", None)
                            if out_tx and getattr(out_tx, "text", None):
                                await websocket.send_json(
                                    {"type": "transcript", "role": "assistant", "text": out_tx.text}
                                )

                            model_turn = getattr(server_content, "model_turn", None)
                            if model_turn and getattr(model_turn, "parts", None):
                                for part in model_turn.parts:
                                    inline = getattr(part, "inline_data", None)
                                    if inline and getattr(inline, "data", None):
                                        b64 = base64.b64encode(inline.data).decode("ascii")
                                        await websocket.send_json(
                                            {"type": "audio", "data": b64, "mimeType": inline.mime_type}
                                        )
                                    elif getattr(part, "text", None):
                                        await websocket.send_json(
                                            {"type": "transcript", "role": "assistant", "text": part.text}
                                        )

                            if getattr(server_content, "turn_complete", False):
                                await websocket.send_json({"type": "status", "state": "live"})

                        tool_call = getattr(response, "tool_call", None)
                        if tool_call and getattr(tool_call, "function_calls", None):
                            calls_snapshot = [
                                (fc.id, fc.name, dict(fc.args or {}))
                                for fc in tool_call.function_calls
                            ]

                            def _run_tools_sync():
                                outputs = []
                                with SessionLocal() as db:
                                    db_user = UserRepository(db).get_by_id(user_id)
                                    executor = (
                                        SosToolExecutionService(
                                            db, db_user, session_location=session_location
                                        )
                                        if db_user
                                        else None
                                    )
                                    for cid, cname, cargs in calls_snapshot:
                                        res = (
                                            executor.execute(cname, cargs)
                                            if executor
                                            else {"error": "User session unavailable."}
                                        )
                                        outputs.append((cid, cname, res))
                                return outputs

                            tool_outputs = await asyncio.to_thread(_run_tools_sync)
                            fn_responses = []
                            for cid, cname, result in tool_outputs:
                                await _emit_tool_discovery_event(websocket, result)
                                await websocket.send_json(
                                    {"type": "tool_result", "tool": cname, "data": result}
                                )
                                fn_responses.append(
                                    types.FunctionResponse(
                                        id=cid, name=cname, response=result
                                    )
                                )
                            await session.send_tool_response(function_responses=fn_responses)
                    if not received_any:
                        break

            async def _client_to_upstream() -> None:
                while True:
                    raw = await websocket.receive_text()
                    msg: Dict[str, Any] = json.loads(raw)
                    msg_type = msg.get("type")
                    if msg_type == "audio" and msg.get("data"):
                        pcm_bytes = base64.b64decode(msg["data"])
                        await session.send_realtime_input(
                            audio=types.Blob(data=pcm_bytes, mime_type="audio/pcm;rate=16000")
                        )
                    elif msg_type == "location_update":
                        _update_session_location(msg)
                    elif msg_type == "audio_stream_end":
                        await session.send_realtime_input(audio_stream_end=True)
                    elif msg_type == "interrupt":
                        await websocket.send_json({"type": "status", "state": "interrupted"})
                    elif msg_type == "text" and msg.get("text"):
                        await session.send_client_content(
                            turns=types.Content(
                                role="user",
                                parts=[types.Part.from_text(text=str(msg["text"]))],
                            ),
                            turn_complete=True,
                        )
                    elif msg_type == "close":
                        break

            recv_task = asyncio.create_task(_upstream_to_client())
            send_task = asyncio.create_task(_client_to_upstream())
            done, pending = await asyncio.wait(
                [recv_task, send_task], return_when=asyncio.FIRST_COMPLETED
            )
            for t in pending:
                t.cancel()
            for t in done:
                exc = t.exception()
                if exc and not isinstance(exc, WebSocketDisconnect):
                    raise exc

    except WebSocketDisconnect:
        return
    except Exception as exc:
        logger.warning("Gemini Live upstream unavailable (%s); switching to text fallback.", type(exc).__name__)
        try:
            await websocket.send_json(
                {
                    "type": "status",
                    "state": "fallback",
                    "message": "Gemini Live voice session unavailable; switched to deterministic text fallback.",
                }
            )
            while True:
                raw = await websocket.receive_text()
                msg = json.loads(raw)
                if msg.get("type") == "location_update":
                    _update_session_location(msg)
                elif msg.get("type") == "text" and msg.get("text"):
                    await _handle_text_fallback(
                        websocket,
                        user_id,
                        str(msg["text"]),
                        str(msg.get("language") or "en"),
                        session_location,
                    )
                elif msg.get("type") == "close":
                    break
        except Exception:
            return
