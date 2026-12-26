#!/bin/sh
# Fetch the CC0 glTF models used by the renderer (see assets/README.md).
set -eu
cd "$(dirname "$0")"
mkdir -p assets
curl -L --fail -o assets/golden-retriever.glb \
  "https://mint.gg/free-3d-models/download/golden-retriever-dog.glb"
curl -L --fail -o assets/avocado.glb \
  "https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/Avocado/glTF-Binary/Avocado.glb"
curl -L --fail -o assets/lantern.glb \
  "https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/Lantern/glTF-Binary/Lantern.glb"
ls -lh assets/
