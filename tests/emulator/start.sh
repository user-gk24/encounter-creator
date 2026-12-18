#!/bin/sh
# Starts the Firebase emulators (Auth + Firestore) for the tests, with the rules in this folder.
# Needs Java and the Firebase CLI (npm install -g firebase-tools). Stop with Ctrl+C.
cd "$(dirname "$0")"
exec firebase emulators:start --project demo-ec --only auth,firestore
