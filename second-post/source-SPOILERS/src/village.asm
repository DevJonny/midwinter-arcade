; ---------------------------------------------------------------- what people do
DoOake::
    say Oake
    flag OAKE
    flag ACORN
    jp Delivered
DoPlant::
    sfx DIG
    flag PLANTED
    call Rebuild
    say Plant
    jp Done
DoIvo::
    say Ivo
    flag IVO
    flag DRAINED
    call NoStones
    call Rebuild
    jp Delivered
DoGarrick::
    say Garrick
    flag GARRICK
    flag KEY
    call NoStones
    call Rebuild
    jp Delivered
DoUnlock::
    sfx NO
    flag CHURCH_OPEN
    call Rebuild
    say Unlock
    jp Done
DoIris::
    say Iris
    flag IRIS
    jp Delivered
DoIrisRing::
    say IrisRing
    flag RINGED
    flag ROPE
    jp Done
DoRing::
    flag RING
    call Rebuild
    say Ring
    jp Done
DoDig::
    sfx DIG
    flag BONE
    call Rebuild
    say Dig
    jp Done
DoDog::
    say Dog
    sfx GET
    flag DOGFED
    call Rebuild
    jp Done
DoCrake::
    say Crake
    flag CRAKE
    has ROPE
    jr nz, Delivered
    say Crake2
Delivered:
    call Count
    has SIXTH
    jr nz, Done
    ld a, [wLetters]
    cp 5
    jr nz, Done
    flag SIXTH
    ld a, 50
    call Frames
    say SixthOpen
    say Sixth
Done:
    call SaveGame
    jp DrawHud
Count::                         ; letters delivered so far
    ld hl, wFlags + F_OAKE
    ld bc, 5
    xor a
.l: add [hl]
    inc hl
    dec c
    jr nz, .l
    ld [wLetters], a
    ret
DoBell::
    has ROPE
    jr nz, .rope
    say BellNoRope
    ret
.rope:
    has SIXTH
    jr nz, .ring
    say BellNotYet
    ret
.ring:
    say Bell1
    ld a, 255
    call PlaySong
    ld a, 40
    call Frames
    ld b, 5
.bong:
    push bc
    sfx BELL
    ld c, 24                    ; the ground feels it
.sh:
    push bc
    ld a, c
    rrca
    and 1
    ldh [hSCX], a
    call Frame
    pop bc
    dec c
    jr nz, .sh
    xor a
    ldh [hSCX], a
    pop bc
    push bc
    ld a, b
    cp 3
    jr nz, .nolights
    ; all down the valley
    flag RUNG
    flag END
    call Rebuild
    call Palettes
.nolights:
    ld a, 90
    call Frames
    pop bc
    dec b
    jr nz, .bong
    say Bell2
    say BellDone
    jp Done
DoFinale::
    say Finale
    xor a
    ld [wShowP], a
    ld a, 3
    call PlaySong
    ld a, 60
    call Frames
    ; the door of the Lamb and Lantern, and this time it does not stop
    ld a, 15
    ld [wCX], a
    ld a, 5
    ld [wCY], a
    xor a
    ld [wRad], a
    inc a
    ld [wFinale], a
.open:
    ld hl, wRad
    inc [hl]
    call UpdateDisc
    ld a, 5
    call Frames
    ld a, [wRad]
    cp 26
    jr nz, .open
    ld a, 200
    call Frames
    ld a, 200
    call Frames
    call FadeOut
    xor a
    ld [wShow], a
    call BlackBar
    ld a, BANK(PicLake)
    ld hl, PicLake
    call LoadPic
    call FadeIn
    ld a, 200
    call Frames
    say End1
    ld a, 120
    call Frames
    say Cred1
    call EraseSave
    ld a, 60
    call Frames
.w: call Frame
    ldh a, [hNew]
    or a
    jr z, .w
    call FadeOut
    jp Title
