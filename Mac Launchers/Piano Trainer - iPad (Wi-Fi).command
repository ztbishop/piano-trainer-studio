#!/bin/bash
ROOT="$(cd "$(dirname "$0")/.." && pwd)"

if ! command -v node >/dev/null 2>&1; then
  echo
  echo "Node.js is required to run this launcher."
  echo
  echo "Please install Node.js from:"
  echo "https://nodejs.org"
  echo
  read -p "Press Enter to exit..."
  exit 1
fi

echo "Piano Trainer - iPad/Tablet (Wi-Fi)"
echo "Hosts the Piano Trainer app on your LAN for iPad/tablet use."
echo "Node.js is required for this launcher."
echo
export PIANO_TRAINER_APP_HOST=0.0.0.0
if ! PIANO_TRAINER_LAUNCHER_TTY="$(tty)" node "$ROOT/local-web-server.js" --open; then
  read -r -p "Press Enter to exit..."
  exit 1
fi
