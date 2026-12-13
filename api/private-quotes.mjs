// Retired: public dashboard now uses display-authorized widgets.
function retired(){return new Response(JSON.stringify({status:'retired'}),{status:410,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});}
export const GET=retired;
export const POST=retired;
