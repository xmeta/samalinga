export function truth(op,p,q){
  if(typeof p!=="boolean")throw Error("Boolean operands required");
  if(op==="no"){if(arguments.length!==2)throw Error("NOT requires one operand");return !p;}
  if(arguments.length!==3||typeof q!=="boolean")throw Error("Binary operator requires two Boolean operands");
  switch(op){case "e":return p&&q;case "o":return p||q;case "eo":return p!==q;case "si":return !p||q;case "bi":return p===q;default:throw Error("Unknown operator");}
}
