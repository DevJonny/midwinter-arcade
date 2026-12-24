# needs rgbds, and python with numpy and pillow
all: build/second-post.gb
build/data.asm: $(wildcard tools/*.py)
	python3 tools/build.py
build/second-post.gb: build/data.asm $(wildcard src/*)
	rgbasm -Weverything -o build/data.o build/data.asm
	rgbasm -Wall -o build/main.o src/main.asm
	rgblink -p 0xFF -m build/second-post.map -n build/second-post.sym -o $@ build/main.o build/data.o
	rgbfix -v -p 0xFF -t "SECOND POST" -m MBC1+RAM+BATTERY -r 2 -l 0x33 -k JO -n 0 -j $@
