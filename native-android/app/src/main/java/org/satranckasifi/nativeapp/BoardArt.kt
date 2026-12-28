package org.satranckasifi.nativeapp

import android.graphics.Paint
import android.graphics.Rect
import android.graphics.Typeface
import androidx.compose.foundation.Canvas
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.nativeCanvas

/** Same classic Unicode piece family and light/dark outline treatment as the web board.
 * Draw with native canvas, not font-sized Text, so accessibility font scaling cannot cut a piece. */
@Composable
internal fun ClassicPiece(piece:Char,modifier:Modifier=Modifier){
    val glyph="♔♕♖♗♘♙♚♛♜♝♞♟"["KQRBNPkqrbnp".indexOf(piece)]
    val paint=remember{Paint(Paint.ANTI_ALIAS_FLAG).apply{typeface=Typeface.create("serif",Typeface.NORMAL)}}
    val bounds=remember{Rect()}
    Canvas(modifier){
        val edge=minOf(size.width,size.height)
        if(edge<=0f)return@Canvas
        paint.textSize=edge
        paint.getTextBounds(glyph.toString(),0,1,bounds)
        if(bounds.width()<=0||bounds.height()<=0)return@Canvas
        paint.textSize=edge*edge*.84f/maxOf(bounds.width(),bounds.height()).toFloat()
        paint.getTextBounds(glyph.toString(),0,1,bounds)
        val x=size.width/2-(bounds.left+bounds.right)/2f
        val y=size.height/2-(bounds.top+bounds.bottom)/2f
        drawIntoCanvas{canvas->
            val native=canvas.nativeCanvas
            val white=piece.isUpperCase()
            paint.style=Paint.Style.FILL
            paint.color=if(white)0xFFFFFDF0.toInt() else 0xFF092D23.toInt()
            paint.setShadowLayer(edge*.018f,0f,edge*.016f,0x44000000)
            native.drawText(glyph.toString(),x,y,paint)
            paint.clearShadowLayer()
            paint.style=Paint.Style.STROKE
            paint.strokeWidth=(edge*(if(white) .017f else .009f)).coerceAtLeast(.6f)
            paint.color=if(white)0xFF224B3C.toInt() else 0xFFF8FAEA.toInt()
            native.drawText(glyph.toString(),x,y,paint)
            paint.style=Paint.Style.FILL
        }
    }
}
