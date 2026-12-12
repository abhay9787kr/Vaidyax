import json
import logging
from pathlib import Path
from typing import Any, Dict, Optional

import joblib

from app.modules.intelligent_care.model_training import (
    ARTIFACTS_DIR,
    METADATA_FILENAME,
    MODEL_FILENAME,
)

logger = logging.getLogger("vaidyax.intelligent_care.registry")


class ModelRegistry:
    """Lazy-loading registry for the trained Intelligent Care ML artifact."""

    def __init__(self, artifacts_dir: Path = ARTIFACTS_DIR) -> None:
        self._artifacts_dir = artifacts_dir
        self._model: Any = None
        self._metadata: Optional[Dict[str, Any]] = None
        self._loaded = False

    def load(self, force: bool = False) -> None:
        if self._loaded and not force:
            return
        self._loaded = True
        model_path = self._artifacts_dir / MODEL_FILENAME
        meta_path = self._artifacts_dir / METADATA_FILENAME

        if not model_path.exists():
            logger.warning("Intelligent Care ML artifact not found at %s; using deterministic fallback.", model_path)
            self._model = None
            self._metadata = None
            return

        try:
            self._model = joblib.load(model_path)
            if meta_path.exists():
                self._metadata = json.loads(meta_path.read_text(encoding="utf-8"))
            else:
                self._metadata = {"model_version": "1.0.0"}
        except Exception as exc:
            logger.warning("Failed to load ML artifact (%s); using deterministic fallback.", type(exc).__name__)
            self._model = None
            self._metadata = None

    @property
    def is_ml_available(self) -> bool:
        self.load()
        return self._model is not None

    @property
    def model(self) -> Any:
        self.load()
        return self._model

    @property
    def metadata(self) -> Dict[str, Any]:
        self.load()
        return self._metadata or {}


model_registry = ModelRegistry()
