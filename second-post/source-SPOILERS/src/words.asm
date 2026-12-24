; ---------------------------------------------------------------- words on the screen
; The text area is 18 by 4 tiles, tile number = column * 4 + row, so each column is 32 bytes running downwards.
ClearText::                     ; empty the buffer and the tiles
    ld hl, wTextBuf
    ld bc, 19 * 32
    call Zero
    ld hl, $8000
    ld bc, 72 * 8
    ld a, [wPol]
    ld e, a
.l: di
    vwait
    ld a, e
    ld [hl+], a
    ld [hl+], a
    ei
    dec bc
    ld a, b
    or c
    jr nz, .l
    xor a
    ld [wPenX], a
    ld [wPenY], a
    ret
PrintChar::                     ; a = letter
    ld l, a
    ld h, 0
    add hl, hl
    add hl, hl
    add hl, hl
    add hl, hl
    ld de, Font
    add hl, de
    ld a, [hl+]
    ld [wTmp], a                ; width
    ld d, h
    ld e, l
    ; where
    ld a, [wPenX]
    and $F8
    ld l, a
    ld h, 0
    add hl, hl
    add hl, hl                  ; column * 32
    ld a, [wPenY]
    ld c, a
    ld b, 0
    add hl, bc
    ld bc, wTextBuf
    add hl, bc
    ld a, 9
.row:
    push af
    ld a, [wPenX]
    and 7
    ld b, a
    ld a, [de]
    inc de
    ld c, 0
    inc b
    jr .in
.sh:
    srl a
    rr c
.in:
    dec b
    jr nz, .sh
    or [hl]
    ld [hl], a
    push hl
    push de
    ld de, 32
    add hl, de
    ld a, c
    or [hl]
    ld [hl], a
    pop de
    pop hl
    inc hl
    pop af
    dec a
    jr nz, .row
    ; send the four tiles it touched
    ld a, [wPenX]
    rrca
    rrca
    rrca
    and 31
    push af
    call SendCol
    pop af
    inc a
    cp 18
    call c, SendCol
    ld a, [wTmp]
    ld b, a
    ld a, [wPenX]
    add b
    ld [wPenX], a
    ret
SendCol:                        ; column a, the two tile rows at the pen
    ld l, a
    ld h, 0
    add hl, hl
    add hl, hl
    add hl, hl
    add hl, hl
    add hl, hl
    ld a, [wPenY]
    and $18
    ld c, a
    ld b, 0
    add hl, bc
    ld d, h
    ld e, l
    ld bc, wTextBuf
    add hl, bc
    push hl
    ld h, d
    ld l, e
    add hl, hl
    ld a, h
    add $80
    ld h, a
    pop de
    ld a, [wPol]
    ld b, a
    ld c, 16
.l: ld a, [de]
    xor b
    inc de
    push bc
    ld b, a
    di
    vwait
    ld a, b
    ld [hl+], a
    ld [hl+], a
    ei
    pop bc
    dec c
    jr nz, .l
    ret
NextChar:                       ; from wTP in bank wTB
    ld a, [wTB]
    call SetBank
    ld hl, wTP
    ld a, [hl+]
    ld h, [hl]
    ld l, a
    ld a, [hl+]
    ld b, a
    ld a, l
    ld [wTP], a
    ld a, h
    ld [wTP + 1], a
    ld a, b
    ret
PrintLine::                     ; a whole line at once: hl = text, a = bank
    ld [wTB], a
    ld a, l
    ld [wTP], a
    ld a, h
    ld [wTP + 1], a
.l: call NextChar
    cp 255
    ret z
    call PrintChar
    jr .l
FillRow:                        ; twenty of tile e at hl
    ld b, 20
.l: call PutV
    inc hl
    dec b
    jr nz, .l
    ld bc, 12
    add hl, bc
    ret
BoxBlank:                       ; the box's paper, without words
    ld hl, MAP1
    ld a, [wPol]
    or a
    ld e, T_LINE + 1
    jr z, .a
    ld e, T_LINE
.a: call FillRow
    ld a, [wPol]
    or a
    ld e, T_WHITE
    jr z, .b
    ld e, T_BLACK
.b: ld c, 5
.l: push bc
    call FillRow
    pop bc
    dec c
    jr nz, .l
    ret
BoxTiles:                       ; now the places where words go
    ld hl, MAP1 + 32 + 1
    ld c, 0
.r: ld e, c
    ld b, 18
.l: call PutV
    inc hl
    ld a, e
    add 4
    ld e, a
    dec b
    jr nz, .l
    ld de, 14
    add hl, de
    inc c
    ld a, c
    cp 4
    jr nz, .r
    ret
Say::                           ; hl = what is said. Opens the box, waits for a button after each page
    ld a, l
    ld [wTP], a
    ld a, h
    ld [wTP + 1], a
    ld a, BANK(TextBank)
    ld [wTB], a
    xor a
    ld [wWalk], a
    ld a, [wBox]
    or a
    jr nz, .page
    inc a
    ld [wBox], a
    ld a, [wLamp]
    dec a                       ; lamp lit: 0, black on white. Dark: $FF, white on black
    ld [wPol], a
    call BoxBlank
.up:
    call Frame
    ld a, [wWY]
    sub 8
    ld [wWY], a
    ; lift the picture if he would be hidden
    ld a, [wY]
    cp 5
    jr c, .nolift
    ld a, [wShow]
    or a
    jr z, .nolift
    ldh a, [hSCY]
    add 8
    cp 33
    jr nc, .nolift
    ldh [hSCY], a
.nolift:
    ld a, [wWY]
    cp 96
    jr nz, .up
    call ClearText
    call BoxTiles
    jr .next
.page:
    call ClearText
.next:
    call NextChar
    cp 255
    jr z, .end
    cp 254
    jr z, .wait
    cp 253
    jr z, .line
    cp 252
    jr z, .jingle
    call PrintChar
    ld hl, wCharN
    inc [hl]
    ld a, [hl]
    and 3
    jr nz, .quiet
    sfx BLIP
.quiet:
    ldh a, [hJoy]
    and 3
    jr z, .slow
    ld a, [wCharN]              ; a held button hurries it along
    and 3
    jr nz, .next
.slow:
    call Frame
    jr .next
.jingle:
    sfx GET
    jr .next
.line:
    xor a
    ld [wPenX], a
    ld a, [wPenY]
    add 11
    ld [wPenY], a
    jr .next
.wait:
    call WaitKey
    jr .page
.end:
    call WaitKey
    ld a, [wKeep]
    or a
    ret nz
CloseBox::
    ld a, [wBox]
    or a
    ret z
    xor a
    ld [wBox], a
    call BoxBlank
.down:
    call Frame
    ld a, [wWY]
    add 8
    ld [wWY], a
    ldh a, [hSCY]
    sub 8
    jr c, .flat
    ldh [hSCY], a
.flat:
    ld a, [wWY]
    ld b, a
    ld a, [wHudWY]
    cp b
    jr nz, .down
    ld a, [wShow]
    or a
    jp nz, DrawHud
    jp BlackBar
WaitKey:                        ; with a small arrow
    call Frame
    ld c, T_ARROW
    ld a, [wPol]
    or a
    jr nz, .p
    inc c
.p: ldh a, [hFrame]
    and 16
    jr nz, .show
    ld a, c
    sub 4                       ; the plain tile of the same colour
    ld c, a
.show:
    ld e, c
    ld hl, MAP1 + 5 * 32 + 18
    call PutV
    ldh a, [hNew]
    and 3
    jr z, WaitKey
    ld [wLastKey], a
    sfx PAGE
    ret

; ---------------------------------------------------------------- the bar at the bottom
BlackBar::
    ld a, $FF
    ld [wPol], a
    call BoxBlank
    ld hl, MAP1
    ld e, T_BLACK
    call FillRow
    ret
DrawHud::
    call BlackBar
    call ClearText
    ld a, 4
    ld [wPenY], a
    ld a, [wHdr + RH_NAME]
    ld l, a
    ld a, [wHdr + RH_NAME + 1]
    ld h, a
    ld a, [wRB]
    call PrintLine
    ld hl, MAP1 + 4
    ld b, 11
    call WordCells
    call DrawLamp
    ; what is in his pocket
    ld b, 0
    has ACORN
    jr z, .i1
    has PLANTED
    jr nz, .i1
    ld b, 1
.i1:
    has BONE
    jr z, .i2
    has DOGFED
    jr nz, .i2
    ld b, 2
.i2:
    has KEY
    jr z, .i3
    has CHURCH_OPEN
    jr nz, .i3
    ld b, 3
.i3:
    has RING
    jr z, .i4
    has RINGED
    jr nz, .i4
    ld b, 4
.i4:
    has ROPE
    jr z, .i5
    has RUNG
    jr nz, .i5
    ld b, 5
.i5:
    ld l, b
    ld h, 0
    REPT 6
    add hl, hl
    ENDR
    ld de, HudItems
    add hl, de
    ld d, h
    ld e, l
    ld a, BANK(HudItems)
    call SetBank
    ld hl, $8000 + T_ITEM * 16
    ld bc, 32
    call CopyV
    ld hl, MAP1 + 15
    ld e, T_ITEM
    call Quad
    ; the letters still to go
    ld a, [wFlags + F_OAKE]
    ld hl, MAP1 + 17
    call Env
    ld a, [wFlags + F_GARRICK]
    call Env
    ld a, [wFlags + F_IVO]
    call Env
    ld a, [wFlags + F_IRIS]
    ld hl, MAP1 + 32 + 17
    call Env
    ld a, [wFlags + F_CRAKE]
Env:
    or a
    ld e, T_LETTER
    jr z, .e
    inc e
.e: call PutV
    inc hl
    ret
DrawLamp::
    ld a, [wLamp]
    or a
    ld e, T_LAMP
    jr nz, .l
    ld e, T_LAMPOFF
.l: ld hl, MAP1 + 1
Quad:                           ; four tiles from e, reading across
    call PutV
    inc hl
    inc e
    call PutV
    inc e
    push de
    ld de, 31
    add hl, de
    pop de
    call PutV
    inc hl
    inc e
    jp PutV
WordCells::                     ; b columns of the top two rows of the text area, at hl
    ld e, 0
.l: call PutV
    push hl
    ld a, l
    add 32
    ld l, a
    inc e
    call PutV
    pop hl
    inc hl
    inc e
    inc e
    inc e
    dec b
    jr nz, .l
    ret
