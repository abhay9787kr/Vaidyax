"""Standalone verification script for the Google Gemini Live API.

Usage:
    cd backend
    GEMINI_API_KEY="..." .venv/bin/python scripts/test_gemini_live.py
"""

import asyncio
import math
import os
import struct
import sys
from pathlib import Path

from google import genai
from google.genai import types

BACKEND_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))

from app.config import get_settings  # noqa: E402


def _generate_pcm16_sine_wave(
    duration_sec: float = 0.6, sample_rate: int = 16000, freq_hz: float = 440.0
) -> bytes:
    """Generate a deterministic 16kHz mono PCM16 test audio sample."""
    total_samples = int(duration_sec * sample_rate)
    samples = [
        int(8000 * math.sin(2.0 * math.pi * freq_hz * i / sample_rate))
        for i in range(total_samples)
    ]
    return struct.pack(f"<{total_samples}h", *samples)


async def run_verification() -> None:
    settings = get_settings()
    api_key = os.environ.get("GEMINI_API_KEY", "").strip() or settings.gemini_api_key.strip()
    model = os.environ.get("GEMINI_LIVE_MODEL", "").strip() or "gemini-3.8-live"
    api_version = os.environ.get("GEMINI_LIVE_API_VERSION", "").strip() or "v1alpha"

    if not api_key:
        print("ERROR: GEMINI_API_KEY is not set.")
        sys.exit(1)

    print(f"Initializing Gemini Developer API client (api_version={api_version}, model={model})")
    client = genai.Client(
        api_key=api_key,
        http_options=types.HttpOptions(api_version=api_version),
    )

    config = types.LiveConnectConfig(
        response_modalities=[types.Modality.AUDIO],
        system_instruction=types.Content(
            parts=[
                types.Part.from_text(
                    text="You are VaidyaX SOS assistant. Reply briefly in 1 sentence."
                )
            ]
        ),
        input_audio_transcription=types.AudioTranscriptionConfig(),
        output_audio_transcription=types.AudioTranscriptionConfig(),
    )

    async with client.aio.live.connect(model=model, config=config) as session:
        print("1. Live session established successfully.")

        # Test A: Text turn -> Audio + Output transcription
        await session.send_client_content(
            turns=types.Content(
                role="user",
                parts=[types.Part.from_text(text="Hello VaidyaX, confirm you are ready.")],
            ),
            turn_complete=True,
        )
        print("2. Sent text input; awaiting Gemini Live response...")

        text_audio_bytes = 0
        text_transcripts: list[str] = []
        async for resp in session.receive():
            sc = getattr(resp, "server_content", None)
            if sc:
                ot = getattr(sc, "output_transcription", None)
                if ot and getattr(ot, "text", None):
                    text_transcripts.append(ot.text)
                mt = getattr(sc, "model_turn", None)
                if mt and getattr(mt, "parts", None):
                    for part in mt.parts:
                        inline = getattr(part, "inline_data", None)
                        if inline and getattr(inline, "data", None):
                            text_audio_bytes += len(inline.data)
                if getattr(sc, "turn_complete", False):
                    break

        print(
            f"3. Text turn complete: received_audio_bytes={text_audio_bytes}, "
            f"output_transcription={''.join(text_transcripts)!r}"
        )

        # Test B: Controlled 16kHz PCM16 audio stream input
        pcm_sample = _generate_pcm16_sine_wave(duration_sec=0.5, sample_rate=16000)
        chunk_size = 3200  # 100ms chunks at 16kHz 16-bit mono
        for offset in range(0, len(pcm_sample), chunk_size):
            await session.send_realtime_input(
                audio=types.Blob(
                    data=pcm_sample[offset : offset + chunk_size],
                    mime_type="audio/pcm;rate=16000",
                )
            )
        await session.send_realtime_input(audio_stream_end=True)
        print(f"4. Streamed {len(pcm_sample)} bytes of 16kHz PCM16 audio input + audio_stream_end.")

    print("5. Closed Gemini Live session cleanly.")


if __name__ == "__main__":
    asyncio.run(run_verification())
