import cairocffi as c
S=512;s=c.ImageSurface(c.FORMAT_ARGB32,S,S);x=c.Context(s)
def rr(a,b,w,h,r):
    from math import pi
    x.new_sub_path();x.arc(a+w-r,b+r,r,-pi/2,0);x.arc(a+w-r,b+h-r,r,0,pi/2);x.arc(a+r,b+h-r,r,pi/2,pi);x.arc(a+r,b+r,r,pi,1.5*pi);x.close_path()
rr(16,16,480,480,104);x.set_source_rgb(14/255,28/255,51/255);x.fill_preserve()
g=c.RadialGradient(256,270,20,256,270,300);g.add_color_stop_rgba(0,.32,.6,1,.95);g.add_color_stop_rgba(1,.1,.2,.4,0);x.set_source(g);x.fill()
rr(92,150,328,204,34);x.set_source_rgb(14/255,28/255,51/255);x.fill_preserve();x.set_source_rgb(1,.824,.353);x.set_line_width(26);x.stroke()
x.move_to(224,204);x.line_to(224,300);x.line_to(306,252);x.close_path();x.set_source_rgb(1,.824,.353);x.set_line_join(c.LINE_JOIN_ROUND);x.set_line_width(14);x.fill_preserve();x.stroke()
s.write_to_png('build/icon.png')
