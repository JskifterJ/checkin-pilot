#!/usr/bin/env bash
# Checkin Pilot terminal demo. Synthetic data only, in a throw-away
# CHECKIN_PILOT_HOME. Makes no network requests.
#   bash demo/run-demo.sh                 # run
#   DEMO_PAUSE=2 bash demo/run-demo.sh    # slower, for recording
set -euo pipefail

APP="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$APP"
[ -d node_modules ] || { echo "Run 'npm install' in $APP first."; exit 1; }
npm run --silent build >/dev/null 2>&1 || node scripts/build.mjs >/dev/null

export CHECKIN_PILOT_HOME="$(mktemp -d "${TMPDIR:-/tmp}/checkin-pilot-demo.XXXXXX")"
export FORCE_COLOR="${FORCE_COLOR:-1}"
unset PASS_TYPE_IDENTIFIER APPLE_TEAM_ID PASS_SIGNER_CERT_PATH PASS_SIGNER_KEY_PATH APPLE_WWDR_CERT_PATH \
      PASS_SIGNER_CERT_PEM PASS_SIGNER_KEY_PEM APPLE_WWDR_CERT_PEM CHECKIN_PILOT_KEY
trap 'rm -rf "$CHECKIN_PILOT_HOME"' EXIT
PAUSE="${DEMO_PAUSE:-0}"
WORK="$CHECKIN_PILOT_HOME/inbox"
mkdir -p "$WORK"
cp demo/easyjet-booking.eml "$WORK/booking.eml"

if [ -n "${NO_COLOR:-}" ]; then B=; D=; C=; G=; R=; export FORCE_COLOR=0
else B=$'\e[1m'; D=$'\e[2m'; C=$'\e[36m'; G=$'\e[32m'; R=$'\e[0m'; fi
step() { sleep "$PAUSE"; printf '\n%s▸ %s%s\n' "$B$C" "$1" "$R"; }
note() { printf '%s  %s%s\n' "$D" "$1" "$R"; }
cp_() { printf '%s$ checkin-pilot %s%s\n' "$B" "$*" "$R"; node "$APP/dist/cli.js" "$@"; }

printf '%sCheckin Pilot%s  %syour own agent checks you in the second check-in opens%s\n' "$B" "$R" "$D" "$R"
note "data dir: $CHECKIN_PILOT_HOME (synthetic data, deleted at exit)"

# The traveller books on 20 April 2027.
export CHECKIN_PILOT_NOW="2027-04-20T09:30:00+02:00"
step "1. Save the booking e-mail and add it"
cp_ add "$WORK/booking.eml"

step "2. Everything is scheduled locally"
cp_ list

step "3. Fast-forward to 13 May 2027, 07:05: easyJet check-in opens (30 days out)"
export CHECKIN_PILOT_NOW="2027-05-13T07:05:00+02:00"
note "CHECKIN_PILOT_NOW=$CHECKIN_PILOT_NOW"
cp_ due

step "4. The agent reads the airline playbook"
printf '%s$ checkin-pilot playbook easyjet%s  %s(first lines)%s\n' "$B" "$R" "$D" "$R"
PB="$(node "$APP/dist/cli.js" playbook easyjet)"
printf '%s\n' "$PB" | sed -n '9,24p'
note "... (full playbook: free seats only, never touch a captcha, stop on passport forms)"

step "5. The agent checks in on easyjet.com and downloads the boarding pass"
note "(simulated here: a synthetic boarding-pass barcode is rendered with bwip-js)"
BCBP="$(node demo/make-boarding-pass.mjs "$WORK/boarding-pass.png")"
note "boarding-pass.png  ←  PDF417 of \"$BCBP\""
cp_ done demo7k-1 --pass "$WORK/boarding-pass.png"

step "6. Into Apple Wallet"
cp_ wallet demo7k-1
node demo/show-pkpass.mjs "$CHECKIN_PILOT_HOME"/passes/*.pkpass

step "7. Done"
cp_ list
printf '\n%sYour booking never left this machine.%s %sOpen source, runs locally, no account needed.%s\n' "$G$B" "$R" "$D" "$R"
