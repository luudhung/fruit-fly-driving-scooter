"""Read-only opacity evidence for named source atlas cells; no image edits."""
import json,sys
from PIL import Image

result={}
for item in json.load(sys.stdin):
    with Image.open(item['path']) as image:
        alpha=image.convert('RGBA').getchannel('A')
        if image.size!=(item['size'],item['size']):
            raise ValueError('Source atlas dimensions differ from facade metadata')
        width=item['cellPixels']
        for cell in item['cells']:
            x,y=map(int,cell.split(','))
            box=(x*width+2,y*width+2,(x+1)*width-2,(y+1)*width-2)
            if min(box)<0 or box[2]>image.width or box[3]>image.height:
                raise ValueError('Source atlas cell outside image')
            result[item['name']+'|'+cell]=alpha.crop(box).getextrema()[0]==255
print(json.dumps(result,separators=(',',':')))
