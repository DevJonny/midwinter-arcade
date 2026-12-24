// SameBoy, wrapped so that Python can press the buttons
#define GB_INTERNAL
#include "Core/gb.h"
#include <stdlib.h>
#include <string.h>
static uint32_t px[256*224]; static int blocked, blockedAt, blockedPC, romw; static short *au; static int an, acap;
static uint32_t enc(GB_gameboy_t*g,uint8_t r,uint8_t gg,uint8_t b){return r|gg<<8|b<<16|0xff000000u;}
static bool wr(GB_gameboy_t*g,uint16_t a,uint8_t d){ if(a>=0x8000&&a<0xA000){GB_display_sync(g); if(g->vram_write_blocked){blocked++;blockedAt=a;blockedPC=g->pc;}} return true;}
static void smp(GB_gameboy_t*g,GB_sample_t*s){ if(an+2>acap){acap=acap?acap*2:1<<20;au=realloc(au,acap*2);} au[an++]=s->left;au[an++]=s->right;}
static void lg(GB_gameboy_t*g,const char*s,GB_log_attributes_t a){ fputs(s,stderr);}
void*emu_new(const char*rom,const char*boot,int model,int rate){ GB_gameboy_t*g=GB_init(GB_alloc(),model==1?GB_MODEL_CGB_E:model==2?GB_MODEL_MGB:GB_MODEL_DMG_B);
 GB_set_pixels_output(g,px);GB_set_rgb_encode_callback(g,enc);GB_set_log_callback(g,lg);GB_load_boot_rom(g,boot);if(GB_load_rom(g,rom))return 0;
 GB_set_write_memory_callback(g,wr); if(rate){GB_set_sample_rate(g,rate);GB_apu_set_sample_callback(g,smp);} return g;}
void emu_frames(void*g,int keys,int n){ for(int k=0;k<8;k++)GB_set_key_state(g,k,keys>>k&1); while(n--)GB_run_frame(g);}
int emu_read(void*g,int a){return GB_safe_read_memory(g,a);}
uint32_t*emu_px(){return px;} int emu_blocked(int*pc,int*at){*pc=blockedPC;*at=blockedAt;return blocked;}
void emu_poke(void*g,int a,int v){GB_write_memory(g,a,v);}
int emu_audio(short**p){*p=au;int n=an;an=0;return n;}
int emu_save(void*g,const char*p){return GB_save_battery(g,p);} int emu_load(void*g,const char*p){return GB_load_battery(g,p);}
int emu_state(void*g,void*b){int n=GB_get_save_state_size(g);if(b)GB_save_state_to_buffer(g,b);return n;} int emu_unstate(void*g,void*b,int n){return GB_load_state_from_buffer(g,b,n);}
