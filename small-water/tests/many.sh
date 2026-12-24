#!/bin/bash
# many.sh MINUTES EVERY SEEDS... : one line summary table per jar, four at a time
m=$1; e=$2; shift 2; mkdir -p /tmp/small-water; printf '%s\n' "$@" | xargs -P4 -I{} sh -c "node $(dirname $0)/watch.js {} $m $e > /tmp/small-water/{}.txt 2>&1"
