#!/usr/bin/env bash
# Inside heavy-job: exercise actual Wayland keys on a private compositor, never the host display.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${TMPDIR:?use the workstation heavy-job runner}" "${STAGE:?supply the private Weston stage}" "${NIRI:?supply the pinned Niri binary}"
state=$(mktemp -d "$TMPDIR/strip-gui.XXXXXX")
input=$state/input
mkdir "$input"
(cd native/panel && RUSTUP_TOOLCHAIN=1.98.0 cargo test --locked --no-run --message-format=json) >"$state/build.jsonl"
binary=$(jq -r 'select(.reason=="compiler-artifact" and .profile.test and .executable!=null) | .executable' "$state/build.jsonl" | tail -1)
cp "$binary" "$input/panel-test"
cp tests/support/isolated-native-check.py "$input/oracle.py"
sha=$(sha256sum "$input/panel-test" | cut -d' ' -f1)
helper="$HOME/ai-society/softwareco/infra/workstation/.pi/skills/nested-niri-gui-isolation/scripts/headless-niri.py"
for case in isolated_gtk_directory_focus_only_preserves_rows_and_scroll isolated_gtk_directory_search_actions; do
  private=$state-$case
  python3 -B "$helper" --state "$private" --stage "$STAGE" --niri "$NIRI" --inputs "$input" --command-seconds 100 -- /usr/bin/python3 -B /work/payload/oracle.py --case "$case" --binary /work/payload/panel-test --sha256 "$sha"
  jq -e --arg case "app::gui_tests::$case" --arg sha "$sha" '.case == $case and .test_sha256 == $sha and .test_exit_status == 0 and .private_bus_clean' "$private/native-case-result.json" >/dev/null
  for receipt in result supervisor-result; do jq -e '.ok and .clean' "$private/$receipt.json" >/dev/null; done
  cat "$private/native-case-result.json"
done
