gcc -O2 -w -std=gnu11 -shared -fPIC -DGB_INTERNAL -Dnounroll= -DGB_VERSION='"t"' -DGB_COPYRIGHT_YEAR='"2026"' -D_GNU_SOURCE -I$HOME/w/SameBoy -o build/emu.so test/emu.c $HOME/w/SameBoy/Core/*.c -lm
