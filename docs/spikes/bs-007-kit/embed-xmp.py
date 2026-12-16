from PIL import Image
from PIL.PngImagePlugin import PngInfo
X=('<?xpacket begin="﻿" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:Iptc4xmpExt="http://iptc.org/std/Iptc4xmpExt/2008-02-29/" xmlns:xmpDM="http://ns.adobe.com/xap/1.0/" xmlns:plus="http://ns.useplus.org/ldf/xmp/1.0/" Iptc4xmpExt:DigitalSourceType="http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia" xmp:CreatorTool="Band Studio OS" xmlns:xmp="http://ns.adobe.com/xap/1.0/"/></rdf:RDF></x:xmpmeta><?xpacket end="w"?>')
im=Image.open("art.png"); pi=PngInfo(); pi.add_itxt("XML:com.adobe.xmp",X); im.save("xmp.png",pnginfo=pi)
Image.open("art.jpg").save("xmp.jpg",quality=92,xmp=X.encode())
Image.open("art.png").convert("RGB").save("xmp.pdf",resolution=150)
