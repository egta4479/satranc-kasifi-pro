"""Build the original Satranç Kaşifi cross-free chess font (FontTools only).
Only four chess codepoints are supplied, so all other glyphs retain normal fonts.
"""
from pathlib import Path
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

# A three-point royal crown and a rounded, diagonally notched bishop head.
# The detached plinth stripe and outline variants keep the two sides distinct.
KING = [(140,55),(860,55),(860,110),(785,168),(690,183),(630,340),
        (660,418),(730,438),(785,600),(820,733),(690,655),(620,625),
        (500,795),(380,625),(310,655),(180,733),(215,600),(270,438),
        (340,418),(370,340),(310,183),(215,168),(140,110)]
KING_HOLE = [(210,109),(790,109),(757,121),(645,145),(574,335),
             (601,458),(682,480),(736,624),(635,557),(500,709),
             (365,557),(264,624),(318,480),(399,458),(426,335),
             (355,145),(243,121)]
BISHOP = [(155,55),(845,55),(845,115),(766,175),(654,192),(604,327),
          (624,393),(685,402),(710,450),(691,496),(648,512),
          (719,570),(727,628),(705,692),(661,749),(594,793),(500,830),
          (416,791),(343,743),(286,675),(267,611),(273,560),
          (301,522),(352,500),(404,515),(588,662),(622,636),
          (472,511),(408,473),(314,474),(290,448),(315,402),
          (376,393),(396,327),(346,192),(234,175),(155,115)]
# White silhouette has open fill in the base/body and in the rounded head.
BISHOP_BODY_HOLE = [(225,109),(775,109),(736,125),(611,151),(548,326),
                    (575,438),(633,449),(367,449),(425,438),
                    (452,326),(389,151),(264,125)]
BISHOP_HEAD_HOLE = [(350,570),(329,610),(351,667),(409,726),(500,770),
                    (574,739),(629,703),(656,667),(647,640),
                    (620,700),(571,711),(385,562)]

def contour(pen, points, clockwise):
    area = sum(x1*y2-x2*y1 for (x1,y1),(x2,y2) in zip(points,points[1:]+points[:1]))
    pts = points if (area<0)==clockwise else list(reversed(points))
    pen.moveTo(pts[0])
    for point in pts[1:]: pen.lineTo(point)
    pen.closePath()

def glyph(outer, holes=()):
    pen=TTGlyphPen(None)
    contour(pen,outer,True)
    for inner in holes: contour(pen,inner,False)
    return pen.glyph()

def main():
    glyphs={'.notdef':TTGlyphPen(None).glyph(),
           'whiteKing':glyph(KING,[KING_HOLE]),'blackKing':glyph(KING),
           'whiteBishop':glyph(BISHOP,[BISHOP_BODY_HOLE,BISHOP_HEAD_HOLE]),
           'blackBishop':glyph(BISHOP)}
    fb=FontBuilder(1000,isTTF=True)
    fb.setupGlyphOrder(list(glyphs))
    fb.setupCharacterMap({0x2654:'whiteKing',0x2657:'whiteBishop',0x265A:'blackKing',0x265D:'blackBishop'})
    fb.setupGlyf(glyphs)
    fb.setupHorizontalMetrics({name:(1000,0 if name=='.notdef' else g.xMin) for name,g in glyphs.items()})
    fb.setupHorizontalHeader(ascent=850,descent=-150)
    fb.setupNameTable({'familyName':'Kasif Pieces','styleName':'Regular','uniqueFontIdentifier':'KasifPieces-1.0','fullName':'Kasif Pieces Regular','psName':'KasifPieces-Regular'})
    fb.setupOS2(sTypoAscender=850,sTypoDescender=-150,usWinAscent=850,usWinDescent=150)
    fb.setupPost()
    fb.font.recalcTimestamp=False
    # Stable timestamps make the authored binary reproducible.
    fb.font["head"].created=3786912000
    fb.font["head"].modified=3786912000
    fb.font.flavor='woff'
    fb.save(Path(__file__).resolve().parents[1]/'public'/'kasif-pieces-v1.woff')

if __name__=='__main__': main()
