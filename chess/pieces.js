// Original two-tone chess silhouettes drawn on a 64 by 64 grid.
const shapes = {
  p:'<path d="M17 51Q16 45 23 40Q28 35 28 28A10 10 0 1 1 36 28Q36 35 41 40Q48 45 47 51Z"/><path d="M24 30H40M22 42H42" fill="none"/>',
  r:'<path d="M14 11H22V18H28V11H36V18H42V11H50V24L43 29L45 45L49 50H15L19 45L21 29L14 24Z"/><path d="M15 24H49M21 29H43M20 44H44" fill="none"/>',
  b:'<circle cx="32" cy="9" r="3.3"/><path d="M24 37Q8 25 32 12Q56 25 40 37L43 44L49 50H15L21 44Z"/><path d="M38 17L30 27M24 37H40M22 43H42" fill="none"/>',
  k:'<path d="M32 6V19M26 11H38" stroke-width="4" fill="none"/><path d="M18 37Q4 19 18 18Q25 17 32 25Q39 17 46 18Q60 19 46 37L43 42L47 50H17L21 42Z"/><path d="M32 25V34M18 36Q32 31 46 36M21 42Q32 38 43 42" fill="none"/>',
  q:'<path d="M11 21L23 31L21 15L29 28L32 10L35 28L43 15L41 31L53 21L45 39L42 44L48 50H16L22 44L19 39Z"/><path d="M19 38Q32 33 45 38M22 44Q32 40 42 44" fill="none"/><circle cx="11" cy="20" r="3"/><circle cx="21" cy="14" r="3"/><circle cx="32" cy="9" r="3"/><circle cx="43" cy="14" r="3"/><circle cx="53" cy="20" r="3"/>',
  n:'<path d="M17 51Q18 43 28 37Q35 33 33 27L22 34L14 36L9 30L15 21L22 14L21 7L30 12L37 9L37 15Q52 20 51 50Z"/><path d="M38 19Q46 25 44 39M16 28L15 29" fill="none"/><circle cx="24" cy="21" r="1.8" class="eye" stroke="none"/>'
};
export function piece(v){
  const k=v.toLowerCase(), white=k!==v, foot=k==='p'?18:14;
  return '<svg viewBox="0 0 64 64" class="piece '+(white?'light':'dark')+'" aria-hidden="true"><g stroke-linejoin="round" stroke-linecap="round" stroke-width="2.4">'+shapes[k]+
  '<path d="M'+foot+' 49H'+(64-foot)+'L'+(68-foot)+' 55Q'+(68-foot)+' 57 '+(65-foot)+' 57H'+(foot-1)+'Q'+(foot-4)+' 57 '+(foot-4)+' 55Z"/>'+
  '<path d="M'+(foot+2)+' 53H'+(62-foot)+'" opacity=".34" fill="none" stroke-width="1.3"/></g></svg>';
}
