#!/usr/bin/env bash
# Both Unix archives ship this installer, named for the selected OS.
set -euo pipefail
fail() { printf '%s\n' "$1" >&2; exit 1; }
[[ $# -eq 1 && -n "$1" ]] || fail "Usage: bash $0 /path/to/CreatorProject"
name=cocos2x-mcp-server
bundle="$(cd -- "$(dirname -- "$0")" && pwd -P)/$name"
for item in package.json panel/index.js dist/main.js dist/scene-bridge/scene-script.js node_modules/vue/index.js static/icon.png; do
    [[ -f "$bundle/$item" ]] || fail "Extract the entire ZIP before running this installer."
done
project="$(cd -- "$1" && pwd -P)" || fail "Project folder not found."
[[ -d "$project/assets" && ( -f "$project/project.json" || -f "$project/settings/project.json" ) ]] ||
    fail "Select a Creator 2.x project with assets/ and project.json or settings/project.json."
packages="$project/packages"
[[ ! -L "$packages" ]] || fail "Refusing to install through a packages symlink."
mkdir -p -- "$packages"
target="$packages/$name"
[[ ! -e "$target" && ! -L "$target" ]] || fail "Extension already exists. Back it up and move it outside packages/ first."
# mkdir reserves a fresh location, including when two installers start together.
mkdir -- "$target"
trap 'rm -rf -- "$target"' EXIT
for item in dist panel i18n static node_modules package.json README.md; do
    cp -R "$bundle/$item" "$target/"
done
trap - EXIT
printf 'Installed %s\nReopen Creator and choose vberAI · Cocos MCP 2.x from the package menu.\n' "$target"
