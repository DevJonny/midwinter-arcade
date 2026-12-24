; ---------------------------------------------------------------- sound
; Channel 1 sings, 2 plucks, 3 is the bass, 4 is a brush. In the dark only some of them play:
; the tune comes back a part at a time as letters are delivered, and is whole by lantern.
SoundInit::
    ld a, $80
    ldh [rNR52], a
    ld a, $77
    ldh [rNR50], a
    ld a, $FF
    ldh [rNR51], a
    xor a
    ldh [rNR30], a
    ld hl, Wave
    ld c, $30
.w: ld a, [hl+]
    ldh [c], a
    inc c
    ld a, c
    cp $40
    jr nz, .w
    ld a, 255
    ld [wSong], a
    ret
Wave: db $89, $AB, $CD, $EE, $FF, $EE, $DC, $BA, $98, $76, $54, $32, $21, $11, $23, $56
SongTable: dw SongRound, SongWorks, SongRound, SongHome
Tempos: db 15, 12, 21, 16
Hush:                           ; everything off, without a click
    ld a, $08
    ldh [rNR12], a
    ldh [rNR22], a
    ldh [rNR42], a
    ld a, $80
    ldh [rNR14], a
    ldh [rNR24], a
    ldh [rNR44], a
    xor a
    ldh [rNR30], a
    ret
PlaySong::                      ; a = tune, 255 for quiet. The same tune again carries on
    ld b, a
    ld a, [wSong]
    cp b
    ret z
    di
    ld a, 255
    ld [wSong], a
    ei
    push bc
    call Hush
    pop bc
    ld a, b
    cp 255
    ret z
    ld e, a
    ld d, 0
    ld hl, Tempos
    add hl, de
    ld a, [hl]
    ld [wTempo], a
    ld a, 1
    ld [wTempoCnt], a
    xor a
    ld [wBeat], a
    ld hl, SongTable
    add hl, de
    add hl, de
    ldh a, [hBank]
    push af
    ld a, BANK(MusicBank)
    call SetBank
    ld a, [hl+]
    ld h, [hl]
    ld l, a
    ld de, wCh
    ld c, 3
.c: push bc
    ld a, [hl+]
    ld b, a
    ld [de], a
    inc de
    ld a, [hl+]
    ld [de], a
    inc de
    ld c, a
    ld a, b
    ld [de], a
    inc de
    ld a, c
    ld [de], a
    inc de
    ld a, 1
    ld [de], a
    inc de
    pop bc
    dec c
    jr nz, .c
    pop af
    call SetBank
    ld a, b
    ld [wSong], a
    ret

SoundTick:                      ; once a picture, from the VBlank interrupt
    call SfxTick
    ld a, [wSong]
    cp 255
    ret z
    ld hl, wTempoCnt
    dec [hl]
    jp nz, Vibrato
    ld a, [wTempo]
    ld [hl], a
    ; how much of the band is playing
    ld b, 3
    ld a, [wLamp]
    ld c, a
    ld a, [wTitle]
    or c
    ld c, a
    ld a, [wFlags + F_DONE]
    or c
    jr nz, .arr
    ld b, 0
    ld a, [wLetters]
    cp 1
    jr c, .arr
    inc b
    cp 3
    jr c, .arr
    inc b
.arr:
    ld a, b
    ld [wArr], a
    ld hl, wCh
    ld b, 0
.ch:
    push bc
    push hl
    call Channel
    pop hl
    ld de, 5
    add hl, de
    pop bc
    inc b
    ld a, b
    cp 3
    jr nz, .ch
    ; the brush, only by lantern
    ld a, [wBeat]
    ld c, a
    inc a
    cp 6
    jr nz, .bt
    xor a
.bt:
    ld [wBeat], a
    ld a, [wArr]
    cp 3
    ret nz
    ld a, [wSfxBusy]
    bit 3, a
    ret nz
    ld a, [wSong]
    cp 1
    ld a, c
    jr z, .jig
    cp 2
    jr z, .soft
    cp 4
    jr z, .soft
    ret
.jig:
    or a
    jr z, .hard
    cp 3
    jr z, .soft
    cp 2
    jr z, .soft
    cp 5
    ret nz
.soft:
    ld a, $21
    jr .brush
.hard:
    ld a, $41
.brush:
    ldh [rNR42], a
    ld a, $33
    ldh [rNR43], a
    ld a, $80
    ldh [rNR44], a
    ret
Channel:                        ; hl = its record, b = which
    push hl
    ld de, 4
    add hl, de
    dec [hl]
    pop hl
    ret nz
    push hl
    ld a, [hl+]
    ld e, a
    ld d, [hl]
    inc hl
.read:
    ld a, [de]
    cp $FF
    jr nz, .notloop
    ld a, [hl+]
    ld e, a
    ld d, [hl]
    dec hl
    jr .read
.notloop:
    cp $FE
    jr nz, .note
    pop hl
    ld de, 4
    add hl, de
    ld [hl], 200                ; the end: rest, and look again later
    xor a
    jr Note
.note:
    ld c, a
    inc de
    ld a, [de]
    inc de
    inc hl
    inc hl
    ld [hl], a                  ; how long
    pop hl
    ld a, e
    ld [hl+], a
    ld [hl], d
    ld a, c
Note:                           ; a = note or 0, b = channel
    ld c, a
    ld a, b
    or a
    jr z, .one
    dec a
    jr z, .two
    ; bass
    ld a, [wSfxBusy]
    bit 2, a
    ret nz
    xor a
    ldh [rNR30], a
    ld a, [wArr]
    or a
    ret z
    ld b, $60
    cp 3
    jr nz, .bv
    ld b, $40
.bv:
    ld a, c
    or a
    ret z
    call Pitch
    ld a, $80
    ldh [rNR30], a
    ld a, b
    ldh [rNR32], a
    ld a, e
    ldh [rNR33], a
    ld a, d
    or $80
    ldh [rNR34], a
    ret
.one:
    ld a, [wSfxBusy]
    bit 0, a
    ret nz
    xor a
    ld [wAge], a
    ldh [rNR10], a
    ld a, c
    or a
    jr z, .off1
    call Pitch
    ld bc, $0085                ; a musical box
    ld a, [wArr]
    cp 3
    jr nz, .v1
    ld bc, $80A7                ; a reed
.v1:
    ld a, b
    ldh [rNR11], a
    ld a, c
    ldh [rNR12], a
    ld a, e
    ld [wVibLo], a
    ldh [rNR13], a
    ld a, d
    or $80
    ldh [rNR14], a
    ret
.off1:
    ld a, $08
    ldh [rNR12], a
    ld a, $80
    ldh [rNR14], a
    ret
.two:
    ld a, [wSfxBusy]
    bit 1, a
    ret nz
    ld a, [wArr]
    cp 2
    jr c, .off2
    ld b, $32
    jr z, .v2
    ld b, $53
.v2:
    ld a, c
    or a
    ret z                       ; let the last one fade
    call Pitch
    ld a, $40
    ldh [rNR21], a
    ld a, b
    ldh [rNR22], a
    ld a, e
    ldh [rNR23], a
    ld a, d
    or $80
    ldh [rNR24], a
    ret
.off2:
    ld a, $08
    ldh [rNR22], a
    ld a, $80
    ldh [rNR24], a
    ret
Pitch:                          ; c = note to de = its period. Keeps b
    ld a, c
    dec a
    add a
    ld e, a
    ld d, 0
    ld hl, NoteTable
    add hl, de
    ld e, [hl]
    inc hl
    ld d, [hl]
    ret
Vibrato:                        ; long notes on the reed waver a little
    ld a, [wArr]
    cp 3
    ret nz
    ld a, [wSfxBusy]
    bit 0, a
    ret nz
    ld hl, wAge
    ld a, [hl]
    cp 250
    ret nc
    inc [hl]
    cp 26
    ret c
    ld b, a
    ld a, [wVibLo]
    cp $FF
    ret z
    bit 3, b
    jr z, .a
    inc a
.a: ldh [rNR13], a
    ret

; Effects are lists of steps: 0,n wait; 1 + five bytes for channel 1; 2 + four for channel 2; 4 + four for channel 4; $FF end
PlaySfx::                       ; a = which. Keeps everything but a
    push hl
    push de
    ld e, a
    ld d, 0
    ld hl, SfxTable - 2
    add hl, de
    add hl, de
    di
    ld a, [hl+]
    ld h, [hl]
    ld l, a
    ld a, [hl+]
    ld [wSfxBusy], a
    ld a, l
    ld [wSfxPtr], a
    ld a, h
    ld [wSfxPtr + 1], a
    ld a, 1
    ld [wSfxWait], a
    ei
    pop de
    pop hl
    ret
SfxTick:
    ld a, [wSfxBusy]
    or a
    ret z
    ld hl, wSfxWait
    dec [hl]
    ret nz
    ld hl, wSfxPtr
    ld a, [hl+]
    ld h, [hl]
    ld l, a
.s: ld a, [hl+]
    or a
    jr z, .wait
    cp $FF
    jr z, .end
    ld c, LOW(rNR10)
    ld b, 5
    cp 1
    jr z, .out
    ld c, LOW(rNR21)
    ld b, 4
    cp 2
    jr z, .out
    ld c, LOW(rNR41)
.out:
    ld a, [hl+]
    ldh [c], a
    inc c
    dec b
    jr nz, .out
    jr .s
.wait:
    ld a, [hl+]
    ld [wSfxWait], a
    ld a, l
    ld [wSfxPtr], a
    ld a, h
    ld [wSfxPtr + 1], a
    ret
.end:
    xor a
    ld [wSfxBusy], a
    ret
MACRO tone                      ; sweep, duty, envelope, hertz
    db 1, \1, \2, \3, LOW(2048 - 131072 / (\4)), HIGH(2048 - 131072 / (\4)) | $80
ENDM
MACRO tone2                     ; duty, envelope, hertz
    db 2, \1, \2, LOW(2048 - 131072 / (\3)), HIGH(2048 - 131072 / (\3)) | $80
ENDM
MACRO hiss                      ; envelope, colour
    db 4, 0, \1, \2, $80
ENDM
SfxTable: dw .lamp, .out, .no, .blip, .push, .splash, .get, .step, .bell, .dig, .page
.lamp: db 9
    hiss $92, $41
    db 0, 3
    hiss $1C, $53
    tone $15, $80, $64, 330
    db 0, 14
    hiss $44, $44
    db 0, 16, $FF
.out: db 9
    hiss $84, $32
    tone $1C, $80, $53, 392
    db 0, 18, $FF
.no: db 9
    hiss $61, $55
    tone 0, $80, $61, 110
    db 0, 6
    tone 0, $80, $61, 98
    db 0, 8, $FF
.blip: db 2
    tone2 $00, $31, 523
    db 0, 3, $FF
.push: db 8
    hiss $57, $64
    db 0, 15
    hiss $32, $55
    db 0, 4, $FF
.splash: db 9
    hiss $A3, $43
    tone $1D, $80, $73, 262
    db 0, 5
    hiss $74, $31
    db 0, 24, $FF
.get: db 3
    tone 0, $80, $A3, 440
    tone2 $40, $62, 330
    db 0, 7
    tone 0, $80, $A3, 659
    tone2 $40, $62, 523
    db 0, 7
    tone 0, $80, $A5, 880
    tone2 $40, $64, 659
    db 0, 28, $FF
.step: db 8
    hiss $21, $42
    db 0, 3, $FF
.bell: db 15
    tone 0, $80, $F7, 220
    tone2 $00, $B6, 529
    hiss $51, $10
    db 0, 100, $FF
.dig: db 8
    hiss $72, $54
    db 0, 12
    hiss $82, $55
    db 0, 12
    hiss $62, $54
    db 0, 12, $FF
.page: db 8
    hiss $32, $21
    db 0, 6, $FF
