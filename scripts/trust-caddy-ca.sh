#!/usr/bin/env bash
# Trusts the Caddy container's local root CA on this machine so
# https://localhost shows no certificate warnings. Run once; the CA lives in
# the `caddy_data` volume and survives restarts (re-run if you delete it).
set -euo pipefail
cd "$(dirname "$0")/.."

NAME="Caddy Local Authority (effect-monorepo)"
CA_PATH=/data/caddy/pki/authorities/local/root.crt
TMP="$(mktemp -d)"
CERT="$TMP/caddy-local-root.crt"
trap 'rm -rf "$TMP"' EXIT

docker compose up -d caddy >/dev/null

# The CA is generated on first start; give Caddy a moment.
for _ in $(seq 1 20); do
	if docker compose exec -T caddy test -f "$CA_PATH"; then break; fi
	sleep 0.5
done
docker compose cp "caddy:$CA_PATH" "$CERT" >/dev/null
echo "Got Caddy root CA -> installing (may ask for sudo)"

case "$(uname -s)" in
Darwin)
	sudo security add-trusted-cert -d -r trustRoot -k /Library/Keychains/System.keychain "$CERT"
	;;
Linux)
	if command -v update-ca-certificates >/dev/null; then # Debian, Ubuntu, Alpine
		sudo cp "$CERT" /usr/local/share/ca-certificates/caddy-effect-monorepo.crt
		sudo update-ca-certificates
	elif command -v trust >/dev/null; then # Arch, Fedora (p11-kit)
		sudo trust anchor --store "$CERT"
	elif command -v update-ca-trust >/dev/null; then # RHEL
		sudo cp "$CERT" /etc/pki/ca-trust/source/anchors/caddy-effect-monorepo.crt
		sudo update-ca-trust
	else
		echo "Unknown distro: add $CERT to your system trust store manually" >&2
	fi

	# Chrome/Chromium and Firefox on Linux use their own NSS databases.
	if command -v certutil >/dev/null; then
		for db in "$HOME/.pki/nssdb" \
			"$HOME"/.mozilla/firefox/*/ \
			"$HOME"/snap/firefox/common/.mozilla/firefox/*/; do
			[ -f "$db/cert9.db" ] || continue
			certutil -d "sql:$db" -D -n "$NAME" 2>/dev/null || true
			certutil -d "sql:$db" -A -t "C,," -n "$NAME" -i "$CERT"
			echo "Trusted in NSS db: $db"
		done
	else
		echo "Tip: install certutil (nss / libnss3-tools) so Chrome/Firefox trust it too." >&2
	fi
	;;
*)
	echo "Unsupported OS: add $CERT to your trust store manually" >&2
	;;
esac

echo "Done. Restart your browser, then open https://localhost"
