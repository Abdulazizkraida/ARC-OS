#!/usr/bin/env bash
set -Eeuo pipefail
umask 022
cd -- "$(dirname -- "$(realpath -- "$0")")"
fail(){ printf 'ARC OS: %s\n' "$*" >&2; exit 1; }
action=${1:-install}
domain=${2:-}
case "$action" in install|update|rollback|uninstall|check|caddy|check-caddy) ;; *) fail 'Unknown operation' ;; esac
if [[ -z $domain ]]; then read -rp 'Dedicated hostname (e.g. arc.example.com): ' domain; fi
domain=${domain,,}
[[ ${#domain} -le 253 && $domain =~ ^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$ ]] || fail 'Invalid DNS hostname'
base=/var/www/arc-os-$domain
conf=/etc/nginx/sites-available/arc-os-$domain.conf
link=/etc/nginx/sites-enabled/arc-os-$domain.conf
cert=/etc/letsencrypt/live/$domain
hook=/etc/letsencrypt/renewal-hooks/deploy/arc-os-$domain
stamp=$(date -u +%Y%m%dT%H%M%SZ)-$$
files=(index.html app.js app.css reactor.js commands.js dtrf.svg icon-{180,192,512}.png manifest.webmanifest sw.js)
verify(){
 local f
 for f in "${files[@]}"; do
  [[ -s "$1/$f" && -f "$1/$f" && ! -L "$1/$f" ]] || fail "Missing or unsafe $f"
 done
}
render(){ sed -e "s|__DOMAIN__|$domain|g" -e "s|__ROOT__|$base|g" "deploy/$1.conf"; }
if [[ $action == check-caddy ]];then verify docs; render caddy; exit; fi
if [[ $action == check ]]; then verify docs; render https; exit; fi
[[ $EUID == 0 ]] || fail 'Run with sudo.'
exec 9>/run/arc-os.lock
flock -n 9 || fail 'Another ARC OS operation is running'
absent(){ [[ ! -e "$1" && ! -L "$1" ]] || fail "Refusing to replace $1"; }
activate(){
 local temp="$base/.$1-$stamp"
 ln -s -- "$2" "$temp"
 mv -Tf -- "$temp" "$base/$1"
}
stage(){
 verify docs
 new="releases/$stamp"
 mkdir -- "$base/$new"
 local f
 for f in "${files[@]}"; do install -m 0644 "docs/$f" "$base/$new/$f"; done
 verify "$base/$new"
}
managed(){
 [[ -d $base && ! -L $base && ! -L $base/releases && -f $base/.owner && $(cat "$base/.owner") == "ARC OS $domain" ]] || fail 'Unmanaged site'
 [[ ! -e $base/.caddy ]] || return 0
 [[ -f $conf && ! -L $conf && $(readlink "$link") == "$conf" ]] || fail 'Unmanaged vhost'
 cmp -s "$base/.nginx" "$conf" || fail 'Vhost changed manually. Review before proceeding.'
 nginx -t
}
target(){
 local dest
 dest=$(readlink "$base/$1") || fail "No $1 release"
 [[ $dest =~ ^releases/[0-9]{8}T[0-9]{6}Z-[0-9]+$ && ! -L $base/$dest ]] || fail 'Invalid release reference'
 verify "$base/$dest" || return 1
 printf '%s' "$dest"
}
if [[ $action != install && $action != caddy ]];then managed;fi
if [[ $action == caddy || -e $base/.caddy ]];then source deploy/caddy.sh;fi
if [[ $action != install ]]; then
 old=$(target current)
 if [[ $action == uninstall ]]; then
  [[ ! -L $hook && -f $hook ]] && cmp -s deploy/reload-nginx.sh "$hook" || fail 'Modified renewal hook'
  read -rp "Type $domain to disable its website and archive the files: " confirm
  [[ $confirm == "$domain" ]] || fail 'Cancelled'
  backup=/var/backups/arc-os-$domain-$stamp
  install -d -m 0700 "$backup"
  mv "$link" "$backup/enabled"
  if ! nginx -t || ! systemctl reload nginx; then
   mv "$backup/enabled" "$link"
   fail 'Could not disable vhost. Link restored.'
  fi
  mv "$conf" "$hook" "$base" "$backup/"
  echo "Archived in $backup. Certificate retained. Review certbot certificates before retiring it."
  exit
 fi
 if [[ $action == rollback ]]; then new=$(target previous); else stage; fi
 activate previous "$old"
 activate current "$new"
 if ! curl -fsS --noproxy '*' --resolve "$domain:443:127.0.0.1" --max-time 12 "https://$domain/index.html" | cmp -s - "$base/$new/index.html"; then
  activate current "$old"
  if [[ $action == rollback ]];then activate previous "$new";fi
  fail 'HTTPS probe failed. Previous site restored.'
 fi
 echo "$domain now serves $new. Previous release: $old"
 exit
fi
verify docs
email=${3:-}
if [[ -z $email ]];then read -rp 'Certificate contact email: ' email;fi
[[ $email =~ ^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$ ]] || fail 'Invalid contact email'
for f in "$base" "$conf" "$link" "$cert" "$hook" "/etc/letsencrypt/renewal/$domain.conf";do absent "$f";done
[[ -f /etc/debian_version ]] || fail 'Requires Debian or Ubuntu with systemd'
command -v ss >/dev/null || fail 'Install iproute2 for the listener check'
listeners=$(ss -H -ltnp '( sport = :80 or sport = :443 )')
if [[ -n $listeners ]];then
 systemctl is-active --quiet nginx || fail 'Ports 80/443 in use. Keep the existing proxy or use a separate VPS.'
 if grep -v '"nginx"' <<<"$listeners" >/dev/null;then fail 'Another listener owns port 80 or 443';fi
fi
if command -v nginx >/dev/null;then
 config=$(nginx -T 2>&1) || fail 'Existing Nginx configuration is invalid'
 if grep -iFq "$domain" <<<"$config";then fail 'Hostname already appears in Nginx';fi
fi
if [[ ${4:-} != --agree-tos ]];then
 echo "Install Nginx and Certbot, serve https://$domain and accept Let's Encrypt subscriber terms?"
 read -rp 'Type YES to continue: ' answer
 [[ $answer == YES ]] || fail 'Cancelled'
fi
apt-get update
DEBIAN_FRONTEND=noninteractive apt-get install -y nginx certbot ca-certificates curl
systemctl enable --now nginx
nginx -t
[[ -d /etc/nginx/sites-enabled && -d /etc/nginx/sites-available ]] || fail 'Requires Debian Nginx sites-enabled'
mkdir -p /var/www
mkdir "$base" "$base/releases"
echo "ARC OS $domain" > "$base/.owner"
stage
activate current "$new"
render https > "$base/.nginx"
render http > "$base/.http"
# Keep failed installs for diagnosis, with no active site or certificate deletion.
cleanup(){
 local status=$?
 trap - EXIT
 set +e
 if [[ $(readlink "$link") == "$conf" ]];then unlink "$link";fi
 if cmp -s "$conf" "$base/.http" || cmp -s "$conf" "$base/.nginx";then mv "$conf" "$base/failed.conf";fi
 nginx -t && systemctl reload nginx
 echo "Installation stopped. Inspect $base and certbot certificates before retrying." >&2
 exit "$status"
}
(set -o noclobber; cat "$base/.http" > "$conf")
trap cleanup EXIT
ln -s "$conf" "$link"
nginx -t
systemctl reload nginx
certbot certonly --webroot -w "$base" --cert-name "$domain" -d "$domain" --non-interactive --agree-tos --email "$email"
cmp -s "$base/.http" "$conf" || fail 'Vhost changed during installation'
install -m 0644 "$base/.nginx" "$conf"
nginx -t
systemctl reload nginx
curl -fsS --noproxy '*' --resolve "$domain:443:127.0.0.1" --max-time 12 "https://$domain/index.html" | cmp -s - "$base/current/index.html"
mkdir -p "$(dirname "$hook")"
absent "$hook"
install -m 0755 deploy/reload-nginx.sh "$hook"
systemctl enable --now certbot.timer
trap - EXIT
echo "ARC OS ready at https://$domain/"
