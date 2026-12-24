#!/bin/sh
# Checks your answers. Run it with:  sh accuse
#
# It asks six questions, scrambles each answer (shasum) and compares it with
# the scrambled right one below. If all six are right, the answers together make
# the key that unlocks "sealed". It writes nothing and goes nowhere.

cd "$(dirname "$0")" || exit 1

scramble() { printf '%s' "$1" | shasum -a 256 | cut -c1-64; }

ask() {
    printf '\n  %s\n  > ' "$1" >&2
    IFS= read -r reply || exit 1
    printf '%s' "$reply" | tr 'A-Z' 'a-z'
}

digits()  { tr -cd '0-9'; }
letters() { tr -cd 'a-z'; }

# Any form of anybody's name will do.
person() {
    case "$1" in
        *pask*|*gerald*)                 echo pask ;;
        *vaughan*|*dilys*)               echo vaughan ;;
        *bragg*|*colin*)                 echo bragg ;;
        *rao*|*sunita*)                  echo rao ;;
        *lomax*|*pete*)                  echo lomax ;;
        *unsworth*|jo|jo\ *)             echo unsworth ;;
        *bea*)                           echo bea ;;
        *tamsin*|*orrell*)               echo orrell ;;
        *thwaite*|*marcus*)              echo thwaite ;;
        *sethi*|*robin*)                 echo sethi ;;
        *cole*|*ify*|*ifeoma*)           echo cole ;;
        *finch*|*lowell*)                echo finch ;;
        *kell*|*ambrose*)                echo kell ;;
        *achterberg*|*constance*)        echo achterberg ;;
        *)                               echo nobody ;;
    esac
}

printf '\n  NOBODY BELOW\n  Six questions. Take your time.\n' >&2

a1=$(ask '1. How many boxes were robbed? (a number)' | digits)
a2=$(ask '2. Who did it? (a name)');    a2=$(person "$a2")
a3=$(ask '3. Which gallery was Tamsin in? (a number)' | digits)
a4=$(ask '4. Who brought her out? (a name)');    a4=$(person "$a4")
a5=$(ask '5. How long was she below, from wind to wind? (hours:minutes, like 07:05)' | digits)
a6=$(ask '6. Where is she now? (the name of the place, two words)' | letters)

right=0
check() { [ "$(scramble "$1")" = "$2" ] && right=$((right + 1)); }

@CHECKS@

echo
if [ "$right" -ne 6 ]; then
    echo "  $right of the 6 will stand up. The rest won't."
    echo "  Nobody has been told. Go back and look again."
    echo
    exit 1
fi

key=$(scramble "$a1 $a2 $a3 $a4 $a5 $a6")
openssl enc -d -aes-256-cbc -a -K "$key" -iv 00000000000000000000000000000000 < sealed
