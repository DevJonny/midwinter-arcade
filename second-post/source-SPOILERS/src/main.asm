; Second Post - a game for the Nintendo Game Boy (DMG)
; Two villages share one map: the one that is there now, and the one the lantern remembers.
INCLUDE "src/defs.inc"
INCLUDE "build/names.inc"

MACRO vwait                     ; until video memory can be touched. Call with interrupts off
.vw\@:
    ldh a, [rSTAT]
    and 2
    jr nz, .vw\@
ENDM
MACRO flag                      ; set a flag
    ld a, 1
    ld [wFlags + F_\1], a
ENDM
MACRO has                       ; nz when the flag is set
    ld a, [wFlags + F_\1]
    or a
ENDM
MACRO say
    ld hl, Txt\1
    call Say
ENDM
MACRO sfx
    ld a, SFX_\1
    call PlaySfx
ENDM

SECTION "VBlank vector", ROM0[$40]
    jp VBlank
SECTION "STAT vector", ROM0[$48]
    jp Stat
SECTION "Header", ROM0[$100]
    nop
    jp Start
    ds $150 - @, 0

SECTION "Work", WRAM0[$C000]
wOAM:: ds 160
wFlags:: ds 32
wRoom:: ds 1
wX:: ds 1
wY:: ds 1
wDir:: ds 1                     ; 0 down, 1 up, 2 left, 3 right
wLamp:: ds 1
wEntry:: ds 5                   ; room, x, y, dir, lamp when this place was entered
wPX:: ds 1
wPY:: ds 1
wWalk:: ds 1
wStepAlt:: ds 1
wShow:: ds 1                    ; draw the village's people and things
wShowP:: ds 1                   ; draw the postman
wCX:: ds 1
wCY:: ds 1
wRad:: ds 1
wSpanL:: ds 16
wSpanR:: ds 16
wBL:: ds 2
wBD:: ds 2
wPushIdx:: ds 1
wPushOff:: ds 1
wNpcN:: ds 1
wNpc:: ds 32
wFlakeX:: ds 8
wFlakeY:: ds 8
wVbl:: ds 1
wOamReady:: ds 1
wWY:: ds 1
wHudWY:: ds 1
wBGP:: ds 1
wOBP0:: ds 1
wOBP1:: ds 1
wPol:: ds 1                     ; $FF: white on black, 0: black on white
wBox:: ds 1
wKeep:: ds 1
wPenX:: ds 1
wPenY:: ds 1
wTP:: ds 2
wTB:: ds 1
wLastKey:: ds 1
wCharN:: ds 1
wHdr:: ds 25
wRB:: ds 1
wRP:: ds 2
wRnd:: ds 2
wTmp:: ds 4
wLetters:: ds 1
wTitle:: ds 1
wFinale:: ds 1                  ; everybody is in the light
; sound
wSong:: ds 1
wTempo:: ds 1
wTempoCnt:: ds 1
wBeat:: ds 1
wArr:: ds 1
wCh:: ds 15
wAge:: ds 1
wVibLo:: ds 1
wSfxPtr:: ds 2
wSfxWait:: ds 1
wSfxBusy:: ds 1                 ; bit 0: channel 1, bit 1: channel 2, bit 3: channel 4
SECTION "Maps", WRAM0
wTilesD:: ds 320
wTilesL:: ds 320
wColD:: ds 80
wColL:: ds 80
wTextBuf:: ds 19 * 32 + 16
SECTION "Stack", WRAM0[$CF00]
    ds 256
wStackTop::

SECTION "High", HRAM
hDMA:: ds 10
hBank:: ds 1
hLCDC:: ds 1
hSCY:: ds 1
hSCX:: ds 1
hFrame:: ds 1
hJoy:: ds 1
hNew:: ds 1
hTab:: ds 2
hNL:: ds 1
hNR:: ds 1
hOL:: ds 1
hOR:: ds 1
hRow:: ds 1
hT:: ds 1
hU:: ds 1

SECTION "Save", SRAM[$A000]
sMagic:: ds 2
sEntry:: ds 5
sFlags:: ds 32
sSum:: ds 1

SECTION "Main", ROM0
; ---------------------------------------------------------------- start
Start::
    di
    ld sp, wStackTop
.off:
    ldh a, [rLY]
    cp 145
    jr nz, .off
    xor a
    ldh [rLCDC], a
    ld hl, $C000
    ld bc, $0F00
    call Zero
    ld hl, $8000
    ld bc, $2000
    call Zero
    ld hl, DmaCode
    ld c, LOW(hDMA)
    ld b, 10
.dma:
    ld a, [hl+]
    ldh [c], a
    inc c
    dec b
    jr nz, .dma
    call SoundInit
    ld a, 144
    ld [wWY], a
    ld a, $FF
    ld [wBGP], a
    ld [wOBP0], a
    ld [wOBP1], a
    ldh [rBGP], a
    xor a
    ldh [hSCX], a
    ldh [hSCY], a
    ldh [hFrame], a
    ldh [hJoy], a
    ldh [hNew], a
    ld a, 7
    ldh [rWX], a
    ld a, 144
    ldh [rWY], a
    ld a, 200
    ldh [rLYC], a
    ld a, 1
    call SetBank
    ; things that never leave video memory
    ld a, BANK(SprPlayer)
    call SetBank
    ld de, SprPlayer
    ld hl, $8000 + T_PLAYER * 16
    ld bc, 24 * 8
    call CopyV
    ld de, SprBlock
    ld bc, 8 * 8
    call CopyV
    ld de, SprFlake
    ld bc, 8
    call CopyV
    ld de, HudTiles
    ld hl, $8000 + T_HUD * 16
    ld bc, 16 * 8
    call CopyV
    ld hl, wFlakeX
    ld b, 16
.fl:
    call Random
    ld [hl+], a
    dec b
    jr nz, .fl
    ld a, $E7
    ldh [hLCDC], a
    ldh [rLCDC], a
    ld a, $40                   ; interrupt when a chosen line starts
    ldh [rSTAT], a
    xor a
    ldh [rIF], a
    ld a, 3
    ldh [rIE], a
    ei
    jp Title

DmaCode:
    ld a, HIGH(wOAM)
    ldh [rDMA], a
    ld a, 40
.w: dec a
    jr nz, .w
    ret
    nop

Zero::                          ; hl, bc
    ld [hl], 0
    inc hl
    dec bc
    ld a, b
    or c
    jr nz, Zero
    ret
SetBank::
    ldh [hBank], a
    ld [$2000], a
    ret
CopyV::                         ; de to video memory hl, bc pairs of bytes
    di
    vwait
    ld a, [de]
    ld [hl+], a
    inc de
    ld a, [de]
    ld [hl+], a
    ei
    inc de
    dec bc
    ld a, b
    or c
    jr nz, CopyV
    ret
Copy::                          ; de to hl, bc bytes
    ld a, [de]
    ld [hl+], a
    inc de
    dec bc
    ld a, b
    or c
    jr nz, Copy
    ret
PutV::                          ; e to video memory hl
    di
    vwait
    ld [hl], e
    ei
    ret
Random::
    push hl
    ld hl, wRnd
    ld a, [hl+]
    ld h, [hl]
    ld l, a
    or h
    jr nz, .ok
    ld hl, $ACE1
.ok:
    ld a, h
    rra
    ld a, l
    rra
    xor h
    ld h, a
    ld a, l
    rra
    ld a, h
    rra
    xor l
    ld l, a
    xor h
    ld h, a
    ld a, l
    ld [wRnd], a
    ld a, h
    ld [wRnd + 1], a
    xor l
    pop hl
    ret

; ---------------------------------------------------------------- interrupts
VBlank:
    push af
    push bc
    push de
    push hl
    ld a, [wOamReady]
    or a
    jr z, .nodma
    xor a
    ld [wOamReady], a
    call hDMA
.nodma:
    ldh a, [hLCDC]
    ldh [rLCDC], a
    ldh a, [hSCY]
    ldh [rSCY], a
    ldh a, [hSCX]
    ldh [rSCX], a
    ld a, [wBGP]
    ldh [rBGP], a
    ld a, [wOBP0]
    ldh [rOBP0], a
    ld a, [wOBP1]
    ldh [rOBP1], a
    ld a, [wWY]
    ldh [rWY], a
    dec a
    cp 143
    jr c, .lyc
    ld a, 200
.lyc:
    ldh [rLYC], a
    ld a, 1
    ld [wVbl], a
    ldh a, [hFrame]
    inc a
    ldh [hFrame], a
    ldh a, [hBank]
    push af
    ld a, BANK(MusicBank)
    ld [$2000], a
    call SoundTick
    pop af
    ld [$2000], a
    pop hl
    pop de
    pop bc
    pop af
    reti
Stat:                           ; the line above the window: from here down, tiles are counted from $8000
    push af
.w: ldh a, [rSTAT]
    and 3
    jr nz, .w
    ldh a, [hLCDC]
    or $10
    ldh [rLCDC], a
    pop af
    reti

Frame::                         ; draw, wait for the next picture, read the buttons
    call DrawSprites
    ld a, 1
    ld [wOamReady], a
.w: halt
    nop
    ld a, [wVbl]
    or a
    jr z, .w
    xor a
    ld [wVbl], a
    ld a, $20
    ldh [rP1], a
    ldh a, [rP1]
    ldh a, [rP1]
    cpl
    and 15
    swap a
    ld b, a
    ld a, $10
    ldh [rP1], a
    ldh a, [rP1]
    ldh a, [rP1]
    ldh a, [rP1]
    ldh a, [rP1]
    cpl
    and 15
    or b
    ld b, a
    ld a, $30
    ldh [rP1], a
    ldh a, [hJoy]
    cpl
    and b
    ldh [hNew], a
    ld a, b
    ldh [hJoy], a
    ret
Frames::                        ; a of them
    push af
    call Frame
    pop af
    dec a
    jr nz, Frames
    ret

; ---------------------------------------------------------------- fades
FadeTab: db $E4, $F9, $FE, $FF
FadeOut::
    ld c, 1
.l: push bc
    ld b, 0
    ld hl, FadeTab
    add hl, bc
    ld a, [hl]
    ld [wBGP], a
    ld [wOBP0], a
    ld [wOBP1], a
    ld a, 4
    call Frames
    pop bc
    inc c
    ld a, c
    cp 4
    jr nz, .l
    ret
FadeIn::
    ld c, 2
.l: push bc
    ld b, 0
    ld hl, FadeTab
    add hl, bc
    ld a, [hl]
    ld [wBGP], a
    ld [wOBP0], a
    ld [wOBP1], a
    ld a, 4
    call Frames
    pop bc
    dec c
    jr nz, .l
    ; fall through
Palettes::
    ld a, $E4
    ld [wBGP], a
    ld [wOBP1], a
    ld a, $E0
    ld [wOBP0], a
    has END
    ret z
    ld a, $E0
    ld [wOBP1], a
    ret

; ---------------------------------------------------------------- sprites
; attributes: bit 5 mirrors, bit 4 picks the night palette
DrawSprites::
    ld hl, wOAM
    ld a, [wShow]
    or a
    jp z, .clear
    ld a, [wShowP]
    or a
    jr z, .npc
    ; the postman
    ld e, 0
    ld a, [wWalk]
    add a
    add a
    ld d, a
    ld a, [wDir]
    or a
    jr z, .down
    dec a
    jr z, .up
    dec a
    jr nz, .right
    set 5, e
.right:
    ld a, 16
    jr .got
.up:
    ld a, 8
    jr .mirror
.down:
    xor a
.mirror:
    push af
    ld a, [wWalk]
    ld c, a
    ld a, [wStepAlt]
    and c
    jr z, .nm
    set 5, e
.nm:
    pop af
.got:
    add d
    add T_PLAYER
    ld d, a
    ld a, [wPY]
    ld b, a
    ld a, [wPX]
    ld c, a
    call Put16
.npc:
    ld a, [wNpcN]
    or a
    jr z, .blocks
    ld de, wNpc
.nl:
    push af
    ld a, [de]
    ldh [hT], a
    inc de
    ld a, [de]
    ld c, a
    inc de
    ld a, [de]
    ld b, a
    inc de
    ld a, [de]                  ; then or now
    inc de
    push de
    ld e, a
    ld a, [wFinale]
    or a
    jr z, .usual
    ld a, e
    or a
    jr nz, .skip
    jr .here
.usual:
    call Lit                    ; d = 1 when that place is in the light
    ld a, d
    cp e
    jr nz, .skip
.here:
    ; a small breath
    ldh a, [hFrame]
    add c
    and 32
    jr z, .still
    ld a, b
    or a
    jr z, .still
    dec b
.still:
    ld a, e
    or a
    ld e, 0
    jr nz, .day
    ld e, $10
.day:
    ldh a, [hT]
    ld d, a
    call Put16
.skip:
    pop de
    pop af
    dec a
    jr nz, .nl
.blocks:
    ld a, 1
.bl:
    push af
    ldh [hU], a
    ld c, a
    ld b, 0
    push hl
    ld hl, wBL
    add hl, bc
    ld a, [hl]
    pop hl
    ld e, 1
    call DrawBlock
    ldh a, [hU]
    ld c, a
    ld b, 0
    push hl
    ld hl, wBD
    add hl, bc
    ld a, [hl]
    pop hl
    ld e, 0
    call DrawBlock
    pop af
    sub 1
    jr nc, .bl
    ; snow
    ld bc, 0
.snow:
    push hl
    ld hl, wFlakeY
    add hl, bc
    ldh a, [hFrame]
    xor c
    and 1
    add [hl]
    cp 150
    jr c, .in
    ld hl, wFlakeX
    add hl, bc
    call Random
    ld [hl], a
    ld hl, wFlakeY
    add hl, bc
    xor a
.in:
    ld [hl], a
    ld d, a
    ld hl, wFlakeX
    add hl, bc
    ldh a, [hFrame]
    add c
    add c
    add c
    and 7
    jr nz, .nox
    dec [hl]
.nox:
    ld e, [hl]
    pop hl
    ld a, [wWY]
    sub 7
    cp d
    jr c, .off
    ld a, d
    add 16
    ld [hl+], a
    ld a, e
    ld [hl+], a
    ld a, T_FLAKE
    ld [hl+], a
    ld a, $10
    ld [hl+], a
.off:
    inc c
    ld a, c
    cp 8
    jr nz, .snow
.clear:
    ld a, l
    cp 160
    ret nc
    ld [hl], 0
    inc l
    inc l
    inc l
    inc l
    jr .clear

Put16:                          ; b y, c x, d tile, e attributes, into hl. Keeps bc
    ldh a, [hSCY]
    cpl
    inc a
    add b
    ld b, a
    ld a, [wWY]
    sub 16
    cp b
    ret c
    ld a, b
    add 16
    ld [hl+], a
    ld a, c
    add 8
    ld [hl+], a
    ld a, d
    bit 5, e
    jr z, .a
    add 2
.a: ld [hl+], a
    ld a, e
    ld [hl+], a
    ld a, b
    add 16
    ld [hl+], a
    ld a, c
    add 16
    ld [hl+], a
    ld a, d
    bit 5, e
    jr nz, .b
    add 2
.b: ld [hl+], a
    ld a, e
    ld [hl+], a
    ret
Lit::                           ; is the thing at y b, x c wholly in the lantern's light? d = 1 if so
    push hl
    push bc
    push de
    ld a, b
    rrca
    rrca
    rrca
    and 31
    inc a
    ld l, a
    ld h, 0
    ld a, c
    rrca
    rrca
    rrca
    and 31
    ld c, a
    push hl
    ld de, wSpanL
    add hl, de
    ld b, [hl]
    pop hl
    ld de, wSpanR
    add hl, de
    pop de
    ld d, 0
    ld a, c
    cp b
    jr c, .no
    inc a
    cp [hl]
    jr nc, .no
    inc d
.no:
    pop bc
    pop hl
    ret
DrawBlock:                      ; a = cell, e = 1 then / 0 now, hU = which
    cp 255
    ret z
    push hl
    ld d, a
    push de
    ld l, a
    ld h, 0
    ld bc, wColD
    ld a, e
    or a
    jr z, .n
    ld bc, wColL
.n: add hl, bc
    ld a, [hl]
    pop de
    pop hl
    ld b, T_BLOCK
    cp 1
    ret z                       ; buried under something since
    or a
    jr z, .dry
    ld b, T_SUNK
.dry:
    ld a, b
    ldh [hT], a
    ld a, d
    push de
    call CellXY                 ; b y, c x
    pop de
    ; on its way?
    ldh a, [hU]
    ld d, a
    ld a, [wPushIdx]
    cp d
    jr nz, .noff
    ld a, [wLamp]
    cp e
    jr nz, .noff
    ld a, T_BLOCK
    ldh [hT], a
    ld a, [wPushOff]
    ld d, a
    ld a, [wDir]
    or a
    jr z, .od
    dec a
    jr z, .ou
    dec a
    jr z, .ol
    ld a, c
    sub d
    ld c, a
    jr .noff
.ol: ld a, c
    add d
    ld c, a
    jr .noff
.ou: ld a, b
    add d
    ld b, a
    jr .noff
.od: ld a, b
    sub d
    ld b, a
.noff:
    call Lit
    ld a, d
    cp e
    ret nz
    ldh a, [hT]
    ld d, a
    ld a, e
    or a
    ld e, 0
    jr nz, .p
    ld e, $10
.p: jp Put16
CellXY::                        ; a = cell to b = y, c = x in pixels
    ld b, 0
.t: cp 10
    jr c, .u
    sub 10
    inc b
    jr .t
.u: swap a
    ld c, a
    swap b
    ret

; ---------------------------------------------------------------- the round of light
Centre::                        ; put the middle of the light on the postman
    ld a, [wPX]
    add 12
    rrca
    rrca
    rrca
    and 31
    ld [wCX], a
    ld a, [wPY]
    add 12
    rrca
    rrca
    rrca
    and 31
    ld [wCY], a
    ret
UpdateDisc::                    ; redraw only the tiles that have come into the light or gone out of it
    ld a, [wRad]
    ld l, a
    ld h, 0
    add hl, hl
    add hl, hl
    add hl, hl
    add hl, hl
    ld de, DiscTable
    add hl, de
    ld a, l
    ldh [hTab], a
    ld a, h
    ldh [hTab + 1], a
    xor a
    ldh [hRow], a
.row:
    ld c, a
    ld a, [wCY]
    ld b, a
    ld a, c
    sub b
    jr nc, .d
    cpl
.d: ld e, a
    ld d, 0
    ldh a, [hTab]
    ld l, a
    ldh a, [hTab + 1]
    ld h, a
    add hl, de
    ld b, [hl]                  ; half width here
    ld a, [wCX]
    sub b
    jr nc, .l0
    xor a
.l0:
    ldh [hNL], a
    ld a, [wCX]
    add b
    cp 21
    jr c, .r0
    ld a, 20
.r0:
    ldh [hNR], a
    ; what was lit in this row before
    ld d, 0
    ld e, c
    ld hl, wSpanL
    add hl, de
    ld a, [hl]
    ldh [hOL], a
    ld hl, wSpanR
    add hl, de
    ld a, [hl]
    ldh [hOR], a
    ld a, b
    or a
    jr nz, .new
    ldh a, [hOL]
    ldh [hNL], a
    ldh [hNR], a
.new:
    ldh a, [hOL]
    ld b, a
    ldh a, [hOR]
    cp b
    jr nz, .old
    ldh a, [hNL]
    ldh [hOL], a
    ldh [hOR], a
.old:
    ; remember
    ldh a, [hNR]
    ld [hl], a
    ld hl, wSpanL
    add hl, de
    ldh a, [hNL]
    ld [hl], a
    ; left side
    ldh a, [hNL]
    ld b, a
    ldh a, [hOL]
    cp b
    jr z, .right
    jr c, .shrinkL
    ld c, a                     ; NL < OL: light [NL, min(OL, NR))
    ldh a, [hNR]
    cp c
    jr nc, .gl
    ld c, a
.gl:
    call FillLight
    jr .right
.shrinkL:                       ; OL < NL: dark [OL, min(NL, OR))
    ld c, b
    ld b, a
    ldh a, [hOR]
    cp c
    jr nc, .sl
    ld c, a
.sl:
    call FillDark
.right:
    ldh a, [hNR]
    ld c, a
    ldh a, [hOR]
    cp c
    jr z, .next
    jr nc, .shrinkR
    ld b, a                     ; OR < NR: light [max(OR, NL), NR)
    ldh a, [hNL]
    cp b
    jr c, .gr
    ld b, a
.gr:
    call FillLight
    jr .next
.shrinkR:                       ; NR < OR: dark [max(NR, OL), OR)
    ld b, c
    ld c, a
    ldh a, [hOL]
    cp b
    jr c, .sr
    ld b, a
.sr:
    call FillDark
.next:
    ldh a, [hRow]
    inc a
    ldh [hRow], a
    cp 16
    jp nz, .row
    ret
FillLight:                      ; columns b to c-1 of this row
    ld hl, wTilesL
    jr Fill
FillDark:
    ld hl, wTilesD
Fill:
    ld a, b
    cp c
    ret nc
    push hl
    ldh a, [hRow]
    add a
    ld e, a
    ld d, 0
    ld hl, Mul20
    add hl, de
    ld e, [hl]
    inc hl
    ld d, [hl]
    pop hl
    add hl, de
    ld e, b
    ld d, 0
    add hl, de
    ld d, h
    ld e, l
    call MapAddr
.l: ld a, [de]
    push de
    ld e, a
    call PutV
    pop de
    inc de
    inc hl
    inc b
    ld a, b
    cp c
    jr c, .l
    ret
MapAddr:                        ; hl = map address of row hRow, column b
    ldh a, [hRow]
    swap a
    rlca
    ld l, a
    and 3
    add HIGH(MAP0)
    ld h, a
    ld a, l
    and $E0
    or b
    ld l, a
    ret
Mul20:
    FOR I, 16
    dw I * 20
    ENDR
RedrawAll::                     ; the whole picture, by the light there is
    xor a
    ldh [hRow], a
.row:
    ld e, a
    ld d, 0
    ld hl, wSpanL
    add hl, de
    ld a, [hl]
    ldh [hOL], a
    ld hl, wSpanR
    add hl, de
    ld a, [hl]
    ldh [hOR], a
    ld b, 0
    ldh a, [hOL]
    ld c, a
    call FillDark
    ldh a, [hOL]
    ld b, a
    ldh a, [hOR]
    ld c, a
    call FillLight
    ldh a, [hOR]
    ld b, a
    ld c, 20
    call FillDark
    ldh a, [hRow]
    inc a
    ldh [hRow], a
    cp 16
    jr nz, .row
    ret
NoLight::
    ld hl, wSpanL
    ld bc, 32
    call Zero
    ret

; ---------------------------------------------------------------- rooms
LoadRoom::                      ; wRoom, while the screen is black
    ld a, [wRoom]
    ld e, a
    ld d, 0
    ld hl, RoomTable
    add hl, de
    add hl, de
    add hl, de
    ld a, [hl+]
    ld [wRB], a
    call SetBank
    ld a, [hl+]
    ld [wRP], a
    ld e, a
    ld a, [hl]
    ld [wRP + 1], a
    ld d, a
    ld hl, wHdr
    ld bc, 25
    call Copy
    ; its tiles
    ld a, [wHdr + RH_TILES]
    ld e, a
    ld a, [wHdr + RH_TILES + 1]
    ld d, a
    ld a, [wHdr + RH_NT]
    call LoadTiles
    ; its people
    ld a, BANK(SprNPC)
    call SetBank
    ld a, [wHdr + RH_NSPR]
    or a
    jr z, .nospr
    ld b, a
    ld de, wHdr + RH_SPR
    ld hl, $8000 + T_NPC * 16
.spr:
    push bc
    ld a, [de]
    inc de
    push de
    push hl
    ld l, a
    ld h, 0
    REPT 6
    add hl, hl
    ENDR
    ld de, SprNPC
    add hl, de
    ld d, h
    ld e, l
    pop hl
    ld bc, 32
    call CopyV
    pop de
    pop bc
    dec b
    jr nz, .spr
.nospr:
    ; its loose stones, unless there is no more need of them
    ld a, [wHdr + RH_BLOCKS]
    ld [wBL], a
    ld [wBD], a
    ld a, [wHdr + RH_BLOCKS + 1]
    ld [wBL + 1], a
    ld [wBD + 1], a
    ld a, 255
    ld [wPushIdx], a
    ld a, [wRoom]
    cp ROOM_MILL
    jr nz, .notmill
    has IVO
    call nz, NoStones
.notmill:
    ld a, [wRoom]
    cp ROOM_SMITHY
    jr nz, .notsm
    has GARRICK
    call nz, NoStones
.notsm:
    call BuildRoom
    call NoLight
    xor a
    ld [wRad], a
    call PlaceMan
    ld a, [wLamp]
    or a
    jr z, .dark
    ld a, RADIUS
    ld [wRad], a
.dark:
    call Centre
    call RedrawAll
    call UpdateDisc
    ; music
    has END
    jr z, .song
    ld a, [wLamp]
    or a
    jr nz, .hush
    flag DONE                   ; the bell has rung and the lamp is out
.hush:
    has DONE
    ret z                       ; the bell has rung, and it is quiet until he puts out the lamp
    xor a
    jp PlaySong
.song:
    ld a, [wHdr + RH_SONG]
    jp PlaySong
NoStones::
    ld a, 255
    ld [wBL], a
    ld [wBL + 1], a
    ld [wBD], a
    ld [wBD + 1], a
    ret
LoadTiles:                      ; de = tiles, a = how many. First 128 at $9000, the rest at $8800
    ld hl, $9000
    cp 129
    jr c, .one
    sub 128
    push af
    ld bc, 128 * 8
    call CopyV
    pop af
    ld hl, $8800
.one:
    ld c, a
    ld b, 0
    sla c
    rl b
    sla c
    rl b
    sla c
    rl b
    jp CopyV
PlaceMan::
    ld a, [wX]
    swap a
    ld [wPX], a
    ld a, [wY]
    swap a
    ld [wPY], a
    ret
BuildRoom::                     ; both villages into memory, with everything that has been done to them
    ld a, [wRB]
    call SetBank
    ld a, [wRP]
    add RH_MAPS
    ld e, a
    ld a, [wRP + 1]
    adc 0
    ld d, a
    ld hl, wTilesD
    ld bc, 800
    call Copy
    ld a, [wHdr + RH_PATCH]
    ld l, a
    ld a, [wHdr + RH_PATCH + 1]
    ld h, a
.patch:
    ld a, [hl+]
    cp 255
    jr z, .npcs
    call FlagA
    jr nz, .do
    ld de, 7
    add hl, de
    jr .patch
.do:
    ld a, [hl+]                 ; then or now
    ld b, a
    ld a, [hl+]                 ; cell
    ld c, a
    ld a, [hl+]                 ; open or solid
    push hl
    push af
    ld hl, wColD
    ld a, b
    or a
    jr z, .c
    ld hl, wColL
.c: ld e, c
    ld d, 0
    add hl, de
    pop af
    ld [hl], a
    ; address of its four tiles: row * 40 + column * 2
    ld a, c
    ld e, 0
.div:
    cp 10
    jr c, .mod
    sub 10
    inc e
    jr .div
.mod:
    add a
    ld c, a                     ; column * 2
    ld l, e
    ld h, 0
    add hl, hl
    add hl, hl
    add hl, hl                  ; 8
    ld d, h
    ld e, l
    add hl, hl
    add hl, hl                  ; 32
    add hl, de                  ; 40
    ld e, c
    ld d, 0
    add hl, de
    ld de, wTilesD
    ld a, b
    or a
    jr z, .t
    ld de, wTilesL
.t: add hl, de
    ld d, h
    ld e, l
    pop hl
    ld a, [hl+]
    ld [de], a
    inc de
    ld a, [hl+]
    ld [de], a
    ld a, e
    add 19
    ld e, a
    jr nc, .nc
    inc d
.nc:
    ld a, [hl+]
    ld [de], a
    inc de
    ld a, [hl+]
    ld [de], a
    jr .patch
.npcs:
    xor a
    ld [wNpcN], a
    ld a, [wHdr + RH_NPC]
    ld l, a
    ld a, [wHdr + RH_NPC + 1]
    ld h, a
    ld de, wNpc
.nl:
    ld a, [hl+]
    cp 255
    ret z
    add a
    add a
    add T_NPC
    ld [wTmp], a
    ld a, [hl+]
    ld [wTmp + 1], a
    ld a, [hl+]
    ld [wTmp + 2], a
    ld a, [hl+]
    call FlagA
    ld a, [hl+]
    jr z, .nl
    call FlagA
    jr nz, .nl
    ; here
    push hl
    ld a, [wTmp]
    ld [de], a
    inc de
    ld a, [wTmp + 1]
    call CellXY
    ld a, c
    ld [de], a
    inc de
    ld a, b
    ld [de], a
    inc de
    ld a, [wTmp + 2]
    ld [de], a
    inc de
    ld hl, wColD
    or a
    jr z, .cd
    ld hl, wColL
.cd:
    ld a, [wTmp + 1]
    ld c, a
    ld b, 0
    add hl, bc
    ld [hl], 1
    ld hl, wNpcN
    inc [hl]
    pop hl
    jr .nl
FlagA::                         ; nz when flag number a is set. Keeps bc, de, hl
    push hl
    push de
    ld e, a
    ld d, 0
    ld hl, wFlags
    add hl, de
    ld a, [hl]
    pop de
    pop hl
    or a
    ret
Rebuild::                       ; after something has changed
    call BuildRoom
    jp RedrawAll

; ---------------------------------------------------------------- walking
Deltas: db 10, -10, -1, 1
Open::                          ; can you stand in cell a, in village b (1 then, 0 now)? z if so
    ld c, a
    call StoneAt                ; carry when a stone is there
    push af
    ld hl, wColD
    ld a, b
    or a
    jr z, .n
    ld hl, wColL
.n: ld e, c
    ld d, 0
    add hl, de
    pop af
    ld a, [hl]
    jr c, .stone
    or a                        ; bare ground only
    ret
.stone:
    cp 2                        ; a stone in the water is something to step on
    ret
StoneAt::                       ; carry if a stone is in cell c in village b; e = which
    ld hl, wBD
    ld a, b
    or a
    jr z, .n
    ld hl, wBL
.n: ld e, 0
    ld a, [hl+]
    cp c
    jr z, .y
    inc e
    ld a, [hl]
    cp c
    jr z, .y
    or a
    ret
.y: scf
    ret
Ahead::                         ; the cell in front, in a. Carry if that is off the edge
    ld a, [wDir]
    or a
    jr z, .d
    dec a
    jr z, .u
    dec a
    jr z, .l
    ld a, [wX]
    cp 9
    jr z, .off
    ld b, 1
    jr .ok
.l: ld a, [wX]
    or a
    jr z, .off
    ld b, -1
    jr .ok
.u: ld a, [wY]
    or a
    jr z, .off
    ld b, -10
    jr .ok
.d: ld a, [wY]
    cp 7
    jr z, .off
    ld b, 10
.ok:
    call Here
    add b
    or a
    ret
.off:
    scf
    ret
Here::                          ; the cell underfoot, in a
    ld a, [wY]
    ld c, a
    add a
    add a
    add c
    add a
    ld c, a
    ld a, [wX]
    add c
    ret
Walk:                           ; a = direction
    ld [wDir], a
    call Ahead
    jp c, Leave
    push af
    ld c, a
    ld a, [wLamp]
    ld b, a
    ld a, c
    call Open
    pop bc                      ; b = cell ahead
    jr nz, .blocked
    ; one step
    ld a, [wStepAlt]
    xor 1
    ld [wStepAlt], a
    call z, StepSound
    ld b, 12
.go:
    push bc
    ld a, b
    cp 4
    jr c, .feet
    cp 10
    jr nc, .feet
    ld a, 1
    jr .set
.feet:
    xor a
.set:
    ld [wWalk], a
    call Slide
    call Square
    jr z, .fr
    ld a, b
    and 1
    call z, Slide               ; one pixel, then two: sixteen in eleven pictures
.fr:
    call Frame
    ld a, [wLamp]
    or a
    jr z, .nl
    call Centre
    call UpdateDisc
.nl:
    pop bc
    dec b
    call Square
    jr nz, .go
    ; arrived
    ld a, [wPX]
    swap a
    ld [wX], a
    ld a, [wPY]
    swap a
    ld [wY], a
    xor a
    ld [wWalk], a
    ret
.blocked:
    ; perhaps it will move
    ld a, [wLamp]
    ld d, a
    ld c, b
    ld b, d
    call StoneAt
    ret nc
    jp Shove
Square:                         ; z when he stands squarely in a cell
    ld a, [wPX]
    ld c, a
    ld a, [wPY]
    or c
    and 15
    ret
Slide:                          ; one pixel the way he faces. Keeps bc
    ld a, [wDir]
    or a
    jr z, .d
    dec a
    jr z, .u
    dec a
    ld hl, wPX
    jr z, .m
    inc [hl]
    ret
.m: dec [hl]
    ret
.d: ld hl, wPY
    inc [hl]
    ret
.u: ld hl, wPY
    dec [hl]
    ret
StepSound:
    sfx STEP
    ret
Shove:                          ; stone e in cell c, village b, on dry ground
    ld a, e
    ldh [hU], a
    ld hl, wColD
    ld a, b
    or a
    jr z, .n
    ld hl, wColL
.n: ld e, c
    ld d, 0
    add hl, de
    ld a, [hl]
    or a
    ret nz
    ld a, [wDir]
    ld e, a
    ld hl, Deltas
    add hl, de
    ld a, [hl]
    add c
    ld c, a                     ; where it would go
    ; stones stay off the edges of the picture
    push bc
    call CellXY
    ld a, c
    or a
    jr z, .no
    cp $90
    jr z, .no
    ld a, b
    or a
    jr z, .no
    cp $70
    jr z, .no
    pop bc
    ld hl, wColD
    ld a, b
    or a
    jr z, .m
    ld hl, wColL
.m: ld e, c
    ld d, 0
    add hl, de
    ld a, [hl]
    cp 1
    ret z
    push af
    call StoneAt
    jr c, .no
    ; it moves
    ldh a, [hU]
    ld e, a
    ld d, 0
    ld a, b
    or a
    jr z, .now
    ; done by lantern: it has been there ever since
    ld hl, wBL
    add hl, de
    ld [hl], c
    ld a, e
    xor 1
    ld e, a
    ld hl, wBD
    add hl, de
    ld a, [hl]
    cp c
    jr nz, .free
    ld hl, wBL
    add hl, de
    ld a, [hl]
    ld hl, wBD
    add hl, de
    ld [hl], a
.free:
    ld a, e
    xor 1
    ld e, a
.now:
    ld hl, wBD
    add hl, de
    ld [hl], c
    ld a, e
    ld [wPushIdx], a
    sfx PUSH
    ld a, 1
    ld [wWalk], a
    ld a, 16
.sl:
    ld [wPushOff], a
    call Frame
    ld a, [wPushOff]
    dec a
    jr nz, .sl
    ld [wWalk], a
    dec a
    ld [wPushIdx], a
    pop af
    cp 2
    ret nz
    sfx SPLASH
    ret
.no:
    pop bc
    ret
Leave:                          ; off the edge of this picture
    ld a, [wDir]
    ld hl, wHdr + RH_NB + 1
    or a
    jr z, .g                    ; south
    dec hl
    dec a
    jr z, .g                    ; north
    inc hl
    inc hl
    dec a
    jr z, .g                    ; west
    inc hl
.g: ld a, [hl]
    cp 255
    ret z
    push af
    call FadeOut
    pop af
    ld [wRoom], a
    ld a, [wDir]
    or a
    ld bc, wY
    ld e, 0
    jr z, .p
    ld e, 7
    dec a
    jr z, .p
    ld bc, wX
    ld e, 9
    dec a
    jr z, .p
    ld e, 0
.p: ld a, e
    ld [bc], a
Arrive::                        ; wRoom, wX, wY, wDir, wLamp are set and the screen is black
    ld a, [wRoom]
    ld hl, wEntry
    ld [hl+], a
    ld a, [wX]
    ld [hl+], a
    ld a, [wY]
    ld [hl+], a
    ld a, [wDir]
    ld [hl+], a
    ld a, [wLamp]
    ld [hl], a
    call SaveGame
Again::
    call LoadRoom
    ld a, 1
    ld [wShow], a
    ld [wShowP], a
    ld a, 128
    ld [wWY], a
    ld [wHudWY], a
    call DrawHud
    jp FadeIn

; ---------------------------------------------------------------- the lantern
Toggle:
    has DONE
    jr z, .may
    say LampOut
    ret
.may:
    call Here
    ld c, a
    ld a, [wLamp]
    xor 1
    ld b, a
    ld a, c
    call Open
    jr z, .can
    sfx NO
    has TOLDSOLID
    ret nz
    flag TOLDSOLID
    ld a, [wLamp]
    or a
    jr z, .d
    say SolidL
    ret
.d: say SolidD
    ret
.can:
    ld a, [wLamp]
    xor 1
    ld [wLamp], a
    jr z, .out
    sfx LAMP
    call Centre
    call DrawLamp
.grow:
    ld hl, wRad
    inc [hl]
    call UpdateDisc
    call Frame
    call Frame
    ld a, [wRad]
    cp RADIUS
    jr nz, .grow
    ret
.out:
    sfx OUT
    call DrawLamp
.shrink:
    ld hl, wRad
    dec [hl]
    call UpdateDisc
    call Frame
    ld a, [wRad]
    or a
    jr nz, .shrink
    has END
    ret z
    ; the lantern is out, and the windows are still lit
    flag DONE
    ld a, 90
    call Frames
    xor a
    jp PlaySong

; ---------------------------------------------------------------- playing
Play::
    call Frame
    ldh a, [hNew]
    ld b, a
    bit B_START, b
    jp nz, .bag
    bit B_SEL, b
    jp nz, .sel
    bit B_B, b
    jr nz, .b
    bit B_A, b
    jr nz, .a
    ldh a, [hJoy]
    ld b, a
    xor a
    bit B_DOWN, b
    jr nz, .w
    inc a
    bit B_UP, b
    jr nz, .w
    inc a
    bit B_LEFT, b
    jr nz, .w
    inc a
    bit B_RIGHT, b
    jr nz, .w
    jr Play
.w: call Walk
    jr Play
.b: call Toggle
    jr Play
.a: call Act
    jr Play
.bag:
    call Bag
    jr Play
.sel:
    say Restart
    ld a, [wLastKey]
    bit B_A, a
    jr z, Play
    call FadeOut
    ld hl, wEntry
    ld a, [hl+]
    ld [wRoom], a
    ld a, [hl+]
    ld [wX], a
    ld a, [hl+]
    ld [wY], a
    ld a, [hl+]
    ld [wDir], a
    has DONE
    ld a, [hl]
    jr z, .keep
    xor a
.keep:
    ld [wLamp], a
    call Again
    jp Play
Act:                            ; look at, or talk to, whatever is in front
    call Ahead
    ret c
    ld b, a
    ld a, [wRB]
    call SetBank
    ld a, [wHdr + RH_ACT]
    ld l, a
    ld a, [wHdr + RH_ACT + 1]
    ld h, a
.l: ld a, [hl+]
    cp 255
    ret z
    ld c, a
    ld a, [wLamp]
    cp c
    ld a, [hl+]
    jr nz, .s4
    cp b
    jr nz, .s4
    ld a, [hl+]
    call FlagA
    ld a, [hl+]
    jr z, .s3
    call FlagA
    jr nz, .s3
    ld a, [hl+]
    ld c, a
    ld a, [hl+]
    ld h, [hl]
    ld l, a
    ld a, c
    or a
    jp z, Say
    jp hl
.s4:
    inc hl
    inc hl
.s3:
    inc hl
    inc hl
    inc hl
    jr .l

MACRO bagline                   ; text, needs, not
    has \2
    jr z, .skip\@
    has \3
    jr nz, .skip\@
    ld hl, Txt\1
    call Say
    ld a, [wLastKey]
    bit B_A, a
    jp z, .done
.skip\@:
ENDM
Bag:
    ld a, 1
    ld [wKeep], a
    bagline H1, ACORN, PLANTED
    bagline H2, BONE, DOGFED
    bagline H3, KEY, CHURCH_OPEN
    bagline H4, RING, RINGED
    bagline H5, ROPE, RUNG
    bagline N1, ALWAYS, OAKE
    bagline N2, ALWAYS, GARRICK
    bagline N3, ALWAYS, IVO
    bagline N4, ALWAYS, IRIS
    bagline N5, ALWAYS, CRAKE
    bagline N6, SIXTH, RUNG
    ld a, [wBox]
    or a
    jr nz, .done
    ld hl, TxtN6
    call Say
.done:
    xor a
    ld [wKeep], a
    jp CloseBox

INCLUDE "src/village.asm"
INCLUDE "src/words.asm"
INCLUDE "src/sound.asm"
INCLUDE "src/title.asm"
