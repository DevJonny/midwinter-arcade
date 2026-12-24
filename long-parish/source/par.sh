#!/bin/bash
# par.sh N : check N seeds on four cores
n=$1; q=$((n/4)); for i in 0 1 2 3; do node check.js $((i*q+1)) $(((i+1)*q)) > /tmp/c$i & done; wait; cat /tmp/c?
