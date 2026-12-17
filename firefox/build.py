"""Create the Firefox add-on ZIP directly from its readable source files."""

import json
from pathlib import Path
import sys
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo


ROOT = Path(__file__).resolve().parent
SOURCE = ROOT / "extension"


def build(output_dir):
    manifest = json.loads((SOURCE / "manifest.json").read_text(encoding="utf-8"))
    output_dir.mkdir(parents=True, exist_ok=True)
    output = output_dir / f"Rail-Journey-Autofill-Firefox-{manifest['version']}.zip"
    inputs = {
        file.relative_to(SOURCE).as_posix(): file
        for file in SOURCE.rglob("*")
        if file.is_file() and not any(part.startswith(".") for part in file.relative_to(SOURCE).parts)
    }
    inputs["LICENSE"] = ROOT / "LICENSE"
    with ZipFile(output, "w") as archive:
        for name, file in sorted(inputs.items()):
            info = ZipInfo(name)
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            archive.writestr(info, file.read_bytes(), compress_type=ZIP_DEFLATED, compresslevel=9)
    print(output)


if __name__ == "__main__":
    build(Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "dist")
