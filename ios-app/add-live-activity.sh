#!/bin/bash
# Puts Ski Planner's Lock Screen / Dynamic Island files into the SkiLiveActivity widget extension
# that you created in Xcode (File → New → Target → Widget Extension, named SkiLiveActivity).
set -e
cd "$(dirname "$0")"
T=ios/App/SkiLiveActivity
if [ ! -d "$T" ]; then
  echo "Can't find $T. First create the Widget Extension target named SkiLiveActivity in Xcode (see README), then run this again."
  exit 1
fi
rm -f "$T/SkiLiveActivity.swift" "$T/SkiLiveActivityControl.swift" "$T/AppIntent.swift" "$T/SkiLiveActivityLiveActivity.swift" "$T/SkiLiveActivityBundle.swift"
cp live-activity/*.swift "$T/"
echo "✅ Live Activity files are in place. In Xcode, pick your iPhone and press Run."
