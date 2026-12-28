package org.satranckasifi.nativeapp

/** Pixel geometry: preserve a square board region without overflowing the viewport. */
internal data class MatchLayoutSpec(val boardWidth:Int,val boardHeight:Int,val panelWidth:Int,val panelHeight:Int,val panelX:Int,val panelY:Int){
    companion object {
        fun calculate(width:Int,height:Int,landscape:Boolean,gap:Int,header:Int):MatchLayoutSpec{
            val w=width.coerceAtLeast(0);val h=height.coerceAtLeast(0)
            if(landscape){
                val g=gap.coerceIn(0,w)
                val left=minOf((w-g)*72/100,h).coerceAtLeast(0)
                return MatchLayoutSpec(left,h,w-left-g,h,left+g,0)
            }
            val g=gap.coerceIn(0,h)
            val top=minOf(w+header,(h-g)*76/100).coerceAtLeast(0)
            return MatchLayoutSpec(w,top,w,h-top-g,0,top+g)
        }
    }
}
