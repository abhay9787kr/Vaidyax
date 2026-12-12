"""OSRM road-routing helper with TTL caching and deterministic haversine fallback."""

from __future__ import annotations

import logging
import time
from dataclasses import dataclass
from typing import Dict, List, Optional, Tuple

import httpx

from app.utils.geo import haversine_km

logger = logging.getLogger("vaidyax.ambulance_grid.routing")

OSRM_BASE_URL = "https://router.project-osrm.org/route/v1/driving"
CACHE_TTL_SECONDS = 180.0
MAX_CACHE_ENTRIES = 300


@dataclass
class RouteEstimate:
    distance_km: float
    duration_min: float
    coordinates: List[List[float]]  # [[lat, lon], ...]
    source: str  # "osrm" | "haversine_fallback"


_route_cache: Dict[Tuple[float, float, float, float], Tuple[float, RouteEstimate]] = {}


def _round_coord(val: float) -> float:
    return round(val, 4)


def _fallback_route(lat1: float, lon1: float, lat2: float, lon2: float) -> RouteEstimate:
    straight_km = haversine_km(lat1, lon1, lat2, lon2)
    # Approximate urban road factor (1.32x straight-line) and 28 km/h urban speed
    road_km = round(max(0.2, straight_km * 1.32), 2)
    duration_min = round(max(1.5, (road_km / 28.0) * 60.0), 1)
    # Generate 12 interpolated waypoints so markers still animate smoothly
    steps = 12
    coords = [
        [
            round(lat1 + (lat2 - lat1) * (i / steps), 6),
            round(lon1 + (lon2 - lon1) * (i / steps), 6),
        ]
        for i in range(steps + 1)
    ]
    return RouteEstimate(
        distance_km=road_km,
        duration_min=duration_min,
        coordinates=coords,
        source="haversine_fallback",
    )


def estimate_road_route(
    lat1: float,
    lon1: float,
    lat2: float,
    lon2: float,
    *,
    allow_external_osrm: bool = True,
) -> RouteEstimate:
    """Fetch road distance, duration, and polyline from OSRM with safe fallback."""
    key = (_round_coord(lat1), _round_coord(lon1), _round_coord(lat2), _round_coord(lon2))
    now = time.monotonic()
    cached = _route_cache.get(key)
    if cached is not None and (now - cached[0]) < CACHE_TTL_SECONDS:
        return cached[1]

    estimate: Optional[RouteEstimate] = None
    if allow_external_osrm:
        url = f"{OSRM_BASE_URL}/{lon1},{lat1};{lon2},{lat2}?overview=full&geometries=geojson"
        try:
            with httpx.Client(timeout=2.5) as client:
                resp = client.get(url)
                if resp.status_code == 200:
                    payload = resp.json()
                    routes = payload.get("routes") or []
                    if routes:
                        best = routes[0]
                        dist_km = round(float(best["distance"]) / 1000.0, 2)
                        dur_min = round(max(1.0, float(best["duration"]) / 60.0), 1)
                        raw_coords = best.get("geometry", {}).get("coordinates", [])
                        coords = [[float(c[1]), float(c[0])] for c in raw_coords if len(c) >= 2]
                        if len(coords) >= 2:
                            estimate = RouteEstimate(
                                distance_km=dist_km,
                                duration_min=dur_min,
                                coordinates=coords,
                                source="osrm",
                            )
        except Exception as exc:
            logger.debug("OSRM lookup failed (%s); using fallback estimate.", exc)

    if estimate is None:
        estimate = _fallback_route(lat1, lon1, lat2, lon2)

    if len(_route_cache) >= MAX_CACHE_ENTRIES:
        oldest_key = next(iter(_route_cache))
        _route_cache.pop(oldest_key, None)
    _route_cache[key] = (now, estimate)
    return estimate
