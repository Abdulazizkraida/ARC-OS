# Sourced only by install.sh. Caddy handles ACME and renewal.
cfg=$(readlink -f /etc/caddy/Caddyfile)
import="import $base/.caddy"
check_caddy(){
 systemctl is-active --quiet caddy || fail 'Expected an active Caddy service'
 [[ -f $cfg ]] || fail 'Caddyfile not found'
 command -v curl >/dev/null || fail 'Install curl first'
 caddy validate --config "$cfg" --adapter caddyfile
}
edit_caddy(){
 local backup tmp
 backup=$(mktemp -d /var/backups/arc-os-caddy.XXXXXXXX)
 tmp=$(mktemp "$(dirname "$cfg")/.arc.XXXXXXXX")
 cp -p "$cfg" "$backup/Caddyfile"
 cp -p "$cfg" "$tmp"
 if [[ $action == install ]];then
  printf '\n%s\n' "$import" >> "$tmp"
 else
  awk -v entry="$import" '$0!=entry' "$cfg" > "$tmp"
 fi
 caddy validate --config "$tmp" --adapter caddyfile
 cmp -s "$cfg" "$backup/Caddyfile" || fail 'Caddyfile changed concurrently'
 cp -p "$tmp" "$backup/candidate"
 mv -Tf "$tmp" "$cfg"
 echo "Caddyfile backup: $backup"
 if ! systemctl reload caddy || { [[ $action == install ]] && ! curl -fsS --noproxy '*' --max-time 7 --retry 10 --retry-all-errors --retry-delay 4 --resolve "$domain:443:127.0.0.1" "https://$domain/index.html" | cmp -s - "$base/current/index.html"; };then
  cmp -s "$cfg" "$backup/candidate" || fail 'Concurrent change. Review backup immediately.'
  cp -p "$backup/Caddyfile" "$cfg"
  systemctl reload caddy
  fail 'Restored earlier Caddyfile. Check DNS and TLS logs before retrying.'
 fi
}
if [[ $action == caddy ]];then
 action=install
 check_caddy
 absent "$base"
 config=$(caddy adapt --config "$cfg" --adapter caddyfile)
 if grep -iFq "$domain" <<<"$config";then fail 'Hostname already in use';fi
 verify docs
 echo "Add https://$domain to Caddy without altering existing routes?"
 read -rp 'Type the hostname to confirm: ' answer
 [[ $answer == "$domain" ]] || fail 'Cancelled'
 mkdir -p /var/www
 mkdir "$base" "$base/releases"
 echo "ARC OS $domain" > "$base/.owner"
 stage
 activate current "$new"
 render caddy > "$base/.caddy"
 edit_caddy
 echo "ARC OS ready at https://$domain/"
 exit
fi
if [[ -e $base/.caddy ]];then
 check_caddy
 [[ ! -L $base/.caddy && $(grep -Fxc "$import" "$cfg") == 1 ]] || fail 'Caddy import changed'
 render caddy | cmp -s - "$base/.caddy" || fail 'Review modified site config'
 if [[ $action == uninstall ]];then
  verify "$base/current"
  read -rp "Type $domain to disable and archive the site: " answer
  [[ $answer == "$domain" ]] || fail 'Cancelled'
  backup=/var/backups/arc-os-$domain-$stamp
  absent "$backup"
  edit_caddy
  mv -T "$base" "$backup"
  echo "Archived in $backup. Caddy manages its own certificate storage."
  exit
 fi
fi
