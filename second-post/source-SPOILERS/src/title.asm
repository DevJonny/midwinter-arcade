; ---------------------------------------------------------------- the envelope, and keeping your place
LoadPic::                       ; a = bank, hl = picture, while the screen is black
    call SetBank
    ld a, [hl+]
    push af
    ld d, h
    ld e, l
    xor a
    ldh [hRow], a
.row:
    ld b, 0
    call MapAddr
    ld bc, 10
    call CopyV
    ldh a, [hRow]
    inc a
    ldh [hRow], a
    cp 16
    jr nz, .row
    pop af
    jp LoadTiles
Title::
    ld a, 1
    ld [wTitle], a
    xor a
    ld [wFinale], a
    ld [wShow], a
    ld [wBox], a
    ld [wLamp], a
    ldh [hSCY], a
    ldh [hSCX], a
    ld hl, wFlags
    ld bc, 32
    call Zero
    ld a, 128
    ld [wWY], a
    ld [wHudWY], a
    call BlackBar
    ld a, BANK(PicTitle)
    ld hl, PicTitle
    call LoadPic
    call ClearText
    ld a, 4
    ld [wPenY], a
    call CheckSave
    jr z, .cont
    ld a, 41
    ld [wPenX], a
    ld hl, TxtStart
    jr .p
.cont:
    ld a, 5
    ld [wPenX], a
    ld hl, TxtCont
.p: ld a, BANK(TextBank)
    call PrintLine
    ld hl, MAP1 + 1
    ld b, 18
    call WordCells
    ld a, 255                   ; from the top
    ld [wSong], a
    xor a
    call PlaySong
    call FadeIn
.w: call Frame
    call Random
    ldh a, [hNew]
    bit B_START, a
    jr nz, .start
    bit B_A, a
    jr nz, .start
    bit B_SEL, a
    jr z, .w
    call CheckSave
    jr nz, .w
    jr .new
.start:
    call CheckSave
    jp z, .load
.new:
    sfx PAGE
    call FadeOut
    call EraseSave
    ld hl, wFlags
    ld bc, 32
    call Zero
    flag ALWAYS
    call Count
    ; words on black
    ld hl, $9000
    ld c, 8
.b: ld e, $FF
    call PutV
    inc hl
    call PutV
    inc hl
    dec c
    jr nz, .b
    ld hl, MAP0
    ld bc, 32 * 18
.m: ld e, 0
    call PutV
    inc hl
    dec bc
    ld a, b
    or c
    jr nz, .m
    call BlackBar
    call Palettes
    ld a, 255
    call PlaySong
    xor a
    ld [wTitle], a
    ld a, 30
    call Frames
    say Intro
    call FadeOut
    ld a, ROOM_GATE
    ld [wRoom], a
    ld a, 1
    ld [wX], a
    ld a, 4
    ld [wY], a
    ld a, 3
    ld [wDir], a
    xor a
    ld [wLamp], a
    call Arrive
    say LampHint
    jp Play
.load:
    sfx PAGE
    call FadeOut
    call OpenSave
    ld de, sEntry
    ld hl, wRoom
    ld bc, 5
    call Copy
    ld de, sFlags
    ld hl, wFlags
    ld bc, 32
    call Copy
    call ShutSave
    call Count
    xor a
    ld [wTitle], a
    call Arrive
    jp Play

OpenSave:
    ld a, $0A
    ld [$0000], a
    ret
ShutSave:
    xor a
    ld [$0000], a
    ret
SaveGame::
    call OpenSave
    ld de, wEntry
    ld hl, sEntry
    ld bc, 5
    call Copy
    ld de, wFlags
    ld bc, 32
    call Copy
    call Sum
    ld [sSum], a
    ld a, 'K'
    ld [sMagic], a
    ld a, 'M'
    ld [sMagic + 1], a
    jr ShutSave
Sum:                            ; of the saved bytes, in a
    ld hl, sEntry
    ld b, 37
    ld a, $5A
.l: add [hl]
    rlca
    inc hl
    dec b
    jr nz, .l
    ret
CheckSave::                     ; z when there is a round to go back to
    call OpenSave
    ld a, [sMagic]
    cp 'K'
    jr nz, .no
    ld a, [sMagic + 1]
    cp 'M'
    jr nz, .no
    call Sum
    ld b, a
    ld a, [sSum]
    cp b
.no:
    push af
    call ShutSave
    pop af
    ret
EraseSave::
    call OpenSave
    xor a
    ld [sMagic], a
    jr ShutSave
