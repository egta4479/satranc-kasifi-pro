// Stable across WebSocket/poll snapshots; changes for sent or received messages,
// including a bounded history whose length remains constant.
export const chatScrollKey=items=>JSON.stringify(items.map(m=>[m.id,m.at,m.side,m.kind,m.text]))
// Do not use scrollIntoView: it may scroll the entire page and move the board.
export function scrollLatest(element){
 if(element)element.scrollTop=element.scrollHeight
}
