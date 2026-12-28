#!/usr/bin/env python3
"""Cria um mouse e um teclado virtuais (uinput). Funciona em X11 e em Wayland.
Recebe comandos pela entrada padrao, uma linha cada."""
import fcntl, os, struct, sys, time

EV_SYN, EV_KEY, EV_REL = 0, 1, 2
BTN_LEFT, BTN_RIGHT = 0x110, 0x111
REL_X, REL_Y, REL_WHEEL, REL_WHEEL_HI = 0, 1, 8, 11
UI_SET_EVBIT, UI_SET_KEYBIT, UI_SET_RELBIT = 0x40045564, 0x40045565, 0x40045566
UI_DEV_CREATE, UI_DEV_DESTROY = 0x5501, 0x5502

def criar(caminho):
    fd = os.open(caminho, os.O_WRONLY | os.O_NONBLOCK)
    for ev in (EV_SYN, EV_KEY, EV_REL):
        fcntl.ioctl(fd, UI_SET_EVBIT, ev)
    for k in list(range(1, 249)) + [BTN_LEFT, BTN_RIGHT]:
        fcntl.ioctl(fd, UI_SET_KEYBIT, k)
    for r in (REL_X, REL_Y, REL_WHEEL, REL_WHEEL_HI):
        fcntl.ioctl(fd, UI_SET_RELBIT, r)
    # struct uinput_user_dev: nome, id (bus, vendor, product, version), ff, 4 x abs[64]
    os.write(fd, struct.pack('80sHHHHi', b'Minha TV Box', 3, 0x1209, 0x7b0c, 1, 0) + bytes(4 * 4 * 64))
    fcntl.ioctl(fd, UI_DEV_CREATE)
    time.sleep(0.4)
    return fd

def main():
    try:
        fd = criar('/dev/uinput')
    except OSError as e:
        print('erro', e.strerror, flush=True)
        return 1
    print('pronto', flush=True)

    def ev(*itens):
        os.write(fd, b''.join(struct.pack('qqHHi', 0, 0, t, c, v) for t, c, v in itens) + struct.pack('qqHHi', 0, 0, 0, 0, 0))

    resto = 0
    for linha in sys.stdin:
        p = linha.split()
        try:
            if p[0] == 'm':
                ev((EV_REL, REL_X, int(p[1])), (EV_REL, REL_Y, int(p[2])))
            elif p[0] == 'w':
                v = int(p[1]); resto += v
                passos = int(resto / 120); resto -= passos * 120
                itens = [(EV_REL, REL_WHEEL_HI, v)]
                if passos:
                    itens.append((EV_REL, REL_WHEEL, passos))
                ev(*itens)
            elif p[0] == 'b':
                ev((EV_KEY, BTN_RIGHT if p[1] == 'r' else BTN_LEFT, int(p[2])))
            elif p[0] == 'k':
                ev((EV_KEY, int(p[1]), int(p[2])))
        except (IndexError, ValueError, OSError):
            pass
    fcntl.ioctl(fd, UI_DEV_DESTROY)
    return 0

if __name__ == '__main__':
    sys.exit(main())
