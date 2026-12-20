#!/bin/bash
cd "$(dirname "$0")/.." || exit 1
node tools/homr/setup.cjs
result=$?
read -r -p "Press Return to close."
exit "$result"
