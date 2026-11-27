#!/usr/bin/env bash
# Generates the Grove Ticket identity into public/brand and src/app/icon.svg.
#
# Family system (from Grove Connect): thick monoline rounded-square frame, geometric bold
# "Grove" wordmark, wide-tracked uppercase product label beneath.
# Grove Ticket's own signature: the frame carries ticket notches on both sides, and in place of
# Connect's arrow sits a leaf (Grove) torn along a perforation — the stub nudged forward: admission.
set -euo pipefail
cd "$(dirname "$0")/.."

FRAME='M14 4H34A10 10 0 0 1 44 14V19.5A4.5 4.5 0 0 0 44 28.5V34A10 10 0 0 1 34 44H14A10 10 0 0 1 4 34V28.5A4.5 4.5 0 0 0 4 19.5V14A10 10 0 0 1 14 4Z'
LEAF='M7 41A34 34 0 0 1 41 7A52 52 0 0 1 7 41Z'

# $1 frame color, $2 leaf body, $3 stub, $4 id suffix
symbol() {
cat <<EOF
<defs><clipPath id="gtb$4"><path d="M-100 -106.4L100 93.6L100 200L-100 200Z"/></clipPath><clipPath id="gts$4"><path d="M-100 -110L100 90L100 -200L-100 -200Z"/></clipPath></defs><path d="$FRAME" fill="none" stroke="$1" stroke-width="4.2"/><g transform="translate(10.6 10.6) scale(0.56)"><path d="$LEAF" fill="$2" clip-path="url(#gtb$4)"/><path d="$LEAF" fill="$3" clip-path="url(#gts$4)" transform="translate(1.8 -1.8)"/></g>
EOF
}
svg() { echo "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"$1\" width=\"$2\" height=\"$3\"><title>Grove Ticket</title>"; }
wordmark() { # $1 text color, $2 label color
  echo "<text x=\"58\" y=\"27\" font-family=\"Outfit, 'Helvetica Neue', Arial, sans-serif\" font-size=\"27\" font-weight=\"700\" letter-spacing=\"-0.5\" fill=\"$1\">Grove</text><text x=\"59\" y=\"41\" font-family=\"Outfit, 'Helvetica Neue', Arial, sans-serif\" font-size=\"8.6\" font-weight=\"500\" letter-spacing=\"4.1\" fill=\"$2\">TICKET</text>"
}

{ svg "0 0 48 48" 48 48; symbol '#0E1311' '#0B7A53' '#075E40' a; echo '</svg>'; } > public/brand/grove-ticket-symbol.svg
{ svg "0 0 48 48" 48 48; symbol '#F6F3EC' '#2FBF84' '#C8F169' a; echo '</svg>'; } > public/brand/grove-ticket-symbol-on-dark.svg
{ svg "0 0 48 48" 48 48; symbol '#0E1311' '#0E1311' '#0E1311' a; echo '</svg>'; } > public/brand/grove-ticket-symbol-mono.svg
{ svg "0 0 48 48" 48 48; echo '<rect width="48" height="48" rx="10" fill="#0E1311"/><g transform="translate(6 6) scale(0.75)">'; symbol '#F6F3EC' '#2FBF84' '#C8F169' i; echo '</g></svg>'; } > public/brand/grove-ticket-app-icon.svg
cp public/brand/grove-ticket-app-icon.svg src/app/icon.svg
{ svg "0 0 48 48" 400 400; echo '<rect width="48" height="48" fill="#0E1311"/><g transform="translate(10.8 10.8) scale(0.55)">'; symbol '#F6F3EC' '#2FBF84' '#C8F169' s; echo '</g></svg>'; } > public/brand/grove-ticket-avatar.svg
{ svg "0 0 180 48" 180 48; symbol '#0E1311' '#0B7A53' '#075E40' l; wordmark '#0E1311' '#0B7A53'; echo '</svg>'; } > public/brand/grove-ticket-logo-light.svg
{ svg "0 0 180 48" 180 48; symbol '#F6F3EC' '#2FBF84' '#C8F169' l; wordmark '#F6F3EC' '#C8F169'; echo '</svg>'; } > public/brand/grove-ticket-logo-dark.svg
cat > public/brand/grove-ticket-watermark.svg <<EOF
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96"><g fill="none" stroke="#0B7A53" stroke-opacity="0.1" stroke-width="1.2"><path d="$FRAME"/><path d="$FRAME" transform="translate(48 48)"/></g></svg>
EOF
echo "brand assets written"
