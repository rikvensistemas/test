function a(t){return Math.max((t.totalValue||0)-(t.discount||0)+(t.surcharge||0),0)}function u(t){return(t.amountPaid||0)>0||(t.creditUsed||0)>0?!0:a(t)<=0}export{u as h,a as o};
