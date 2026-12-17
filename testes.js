// Testes do Balanço Hortifruti — rodar com: node testes.js
const fs = require("fs");
const vm = require("vm");
const html = fs.readFileSync(__dirname + "/index.html", "utf8");
const script = html.match(/<script id="app-logic">([\s\S]*?)<\/script>/)[1];

// --- DOM mínimo para renderizar todas as telas sem navegador ---
const valores = {"b-produto":"tomate","f-produto":"tomate","t-produto":"tomate",
  "b-comp":"0,92","b-larg":"0,92","b-alt":"0,20","f-comp":"0,92","f-larg":"0,92","f-alt":"0,20",
  "t-comp":"0,92","t-larg":"0,92","t-alt":"0,20","t-fcomp":"0,92","t-flarg":"0,92","t-falt":"0,20","t-focup":"100"};
const elementos = {};
function elemento(id){
  if(!elementos[id]) elementos[id] = {id, value: valores[id] || "", innerHTML:"", textContent:"",
    dataset:{}, style:{}, classList:{toggle(){},add(){},remove(){},contains:()=>false},
    click(){}, select(){}, remove(){}, files:[]};
  return elementos[id];
}
const armazenamento = {};
const contexto = {
  console, URLSearchParams, Date, Math, JSON, setTimeout, clearTimeout,
  localStorage:{ getItem:k=>armazenamento[k]||null, setItem:(k,v)=>{armazenamento[k]=v;} },
  location:{search:"", pathname:"/balanco-hortifruti/", protocol:"https:", hostname:"exemplo"},
  history:{replaceState(){}},
  navigator:{},
  alert(){}, confirm:()=>true, prompt:()=>null,
  document:{
    getElementById:elemento,
    querySelector:(sel)=>{
      if(sel.includes("-estados")) return {dataset:{estado:"Arrumado"}};
      if(sel.includes("ocupacoes")) return {dataset:{ocupacao:"100"}};
      return null;
    },
    querySelectorAll:()=>[],
    createElement:()=>elemento("criado-"+Math.random()),
    body:{appendChild(){}}
  }
};
contexto.window = contexto;
contexto.globalThis = contexto;
contexto.scrollTo = ()=>{};
vm.createContext(contexto);
vm.runInContext(script, contexto);
const BH = contexto.BH;

let falhas = 0;
function ok(nome, cond, detalhe){
  console.log((cond ? "OK   " : "FALHA") + " " + nome + (detalhe ? " — " + detalhe : ""));
  if(!cond) falhas++;
}
const perto = (a,b,tol)=>Math.abs(a-b)<=(tol||0.001);

// Volume e kg
ok("volume manual 0,92×0,92×0,20×100%", perto(BH.volumeManual(0.92,0.92,0.20,100),0.16928));
ok("volume manual ocupação 50%", perto(BH.volumeManual(0.92,0.92,0.20,50),0.08464));
ok("kg = volume × densidade (tomate)", perto(BH.kgDe(0.138,540),74.52));
ok("número com vírgula", BH.numero("0,138")===0.138 && BH.numero("20")===20);

// Trava de sanidade
ok("sanidade aceita 540", BH.densidadeValida(540));
ok("sanidade rejeita 40 e 2000", !BH.densidadeValida(40) && !BH.densidadeValida(2000));
ok("sanidade aceita limites 80 e 950", BH.densidadeValida(80) && BH.densidadeValida(950));

// Aprendizado ponderado por qualidade
const exScanBom = {densidade:580, pesoQualidade:BH.pesoQualidade("scan",93)};
const exFoto = {densidade:580, pesoQualidade:BH.pesoQualidade("foto",null)};
ok("peso: scan cobertura alta > foto", exScanBom.pesoQualidade > exFoto.pesoQualidade,
   exScanBom.pesoQualidade+" vs "+exFoto.pesoQualidade);
ok("peso: scan cobertura baixa pesa menos", BH.pesoQualidade("scan",60) < BH.pesoQualidade("scan",85));
const aprendidaScan = BH.densidadeAprendida(540,[exScanBom]);
const aprendidaFoto = BH.densidadeAprendida(540,[exFoto]);
ok("aprendida sobe da tabela em direção ao exemplo", aprendidaScan>540 && aprendidaScan<580, aprendidaScan.toFixed(1));
ok("exemplo de scan bom puxa mais que foto", aprendidaScan > aprendidaFoto);
const comRuim = BH.densidadeAprendida(540,[{densidade:580,pesoQualidade:2},{densidade:580,pesoQualidade:2},{densidade:200,pesoQualidade:0.6}]);
ok("um exemplo ruim não derruba", comRuim>500, comRuim.toFixed(1));

// Densidade efetiva: mesmo estado > produto > tabela
const S = BH.estadoInicial();
ok("sem exemplos usa a tabela", BH.densidadeEfetiva(S,"tomate","Arrumado").densidade===540);
S.exemplos.push({id:"e1",produtoId:"tomate",estado:"Bagunçado / mexicano",densidade:500,pesoQualidade:2});
const geral = BH.densidadeEfetiva(S,"tomate","Arrumado");
ok("exemplo de outro estado vale para o produto", geral.fonte==="aprendida" && geral.densidade<540);
S.exemplos.push({id:"e2",produtoId:"tomate",estado:"Arrumado",densidade:580,pesoQualidade:2});
const mesmoEstado = BH.densidadeEfetiva(S,"tomate","Arrumado");
ok("prefere exemplos do mesmo estado", mesmoEstado.fonte==="aprendida (mesmo estado)" && mesmoEstado.densidade>540,
   mesmoEstado.densidade.toFixed(1));

// Scan por JSON e por link
const malha = Array.from({length:256},(_,i)=>i%30);
const rJson = BH.validarScan({volumeM3:0.138,avgHeightM:0.17,peakM:0.27,coveragePct:93,mesh16x16:malha});
ok("JSON do scan válido com malha", !!rJson.scan && rJson.scan.mesh16x16.length===256);
ok("scan sem volume é rejeitado", !!BH.validarScan({avgHeightM:0.17}).erro);
ok("scan com volume absurdo é rejeitado", !!BH.validarScan({volumeM3:50}).erro);
const link = "?scan=1&volumeM3=0.138&avgHeightM=0.17&peakM=0.27&coveragePct=93&baseComprimentoM=0.93&baseLarguraM=0.89&mesh16x16="+malha.join(",");
const rLink = BH.scanDaUrl(link);
ok("link do scanner lido", !!rLink.scan && rLink.scan.volumeM3===0.138 && rLink.scan.coveragePct===93 &&
   rLink.scan.baseComprimentoM===0.93 && rLink.scan.mesh16x16.length===256);
ok("sem parâmetros não é scan", BH.scanDaUrl("")===null);

// Totais do inventário
const inv = {bancas:[{kg:74.5,perdaKg:2,embalagens:3},{kg:60,perdaKg:0,embalagens:1}]};
const t = BH.totaisInventario(inv);
ok("totais somam bancas/kg/perda/embalagens", t.bancas===2 && perto(t.kg,134.5) && t.perda===2 && t.embalagens===4);

// Mesclagem de backup: só acrescenta, nunca apaga nem sobrescreve
const atual = BH.estadoInicial();
atual.inventarios.push({id:"inv-2026-12-17",data:"2026-12-17",status:"aberto",
  bancas:[{id:"b1",kg:50}]});
atual.exemplos.push({id:"e1",produtoId:"tomate",densidade:580});
const recebido = {produtos:[{id:"tomate",nome:"ALTERADO"}], exemplos:[{id:"e1",densidade:111},{id:"e2",densidade:560}],
  treinos:[{id:"tr1"}], inventarios:[{id:"inv-2026-12-17",data:"2026-12-17",status:"fechado",
    bancas:[{id:"b1",kg:999},{id:"b2",kg:70}]},
    {id:"inv-2026-12-16",data:"2026-12-16",status:"fechado",bancas:[{id:"b3",kg:40}]}]};
const r = BH.mesclarBackup(atual, recebido, false);
ok("backup acrescenta só o que falta", r.exemplos===1 && r.treinos===1 && r.inventarios===1 && r.bancas===2,
   JSON.stringify(r));
ok("backup não sobrescreve o que já existe",
   atual.inventarios[0].bancas[0].kg===50 && atual.inventarios[0].status==="aberto" &&
   atual.exemplos[0].densidade===580 && atual.produtos.find(p=>p.id==="tomate").nome==="Tomate");
const atual2 = BH.estadoInicial();
const r2 = BH.mesclarBackup(atual2, recebido, true);
ok("aprendizado não traz inventários", r2.inventarios===0 && atual2.inventarios.length===0 && r2.exemplos===2);

// Base de produtos
ok("base com 41 produtos", BH.PRODUTOS_BASE.length===41);
const dens = id=>BH.PRODUTOS_BASE.find(p=>p.id===id).densidadeTabela;
ok("densidades da base (tomate/batata/beterraba/abacate/abacaxi)",
   dens("tomate")===540 && dens("batata")===640 && dens("beterraba")===620 && dens("abacate")===450 && dens("abacaxi")===420);

// Renderização de todas as telas (DOM simulado)
for(const tela of ["inicio","inventario","banca","scanner","base","treinos","backup","ajuda"]){
  let erro=null;
  try{ vm.runInContext("ir('"+tela+"')", contexto); }catch(e){ erro=e; }
  ok("tela '"+tela+"' renderiza", !erro && elemento("app").innerHTML.length>200,
     erro?erro.message:elemento("app").innerHTML.length+" caracteres");
}
// Modos de treino e fontes de volume
for(const modo of ["direto","antes-depois","sessao"]){
  let erro=null;
  try{ vm.runInContext("treinoModo='"+modo+"'; ir('treinos')", contexto); }catch(e){ erro=e; }
  ok("treino modo '"+modo+"' renderiza", !erro, erro&&erro.message);
}
for(const fonte of ["scan","manual","foto","digitado"]){
  let erro=null;
  try{ vm.runInContext("treinoModo='direto'; treinoFonteVolume='"+fonte+"'; ir('treinos')", contexto); }catch(e){ erro=e; }
  ok("treino volume via '"+fonte+"' renderiza", !erro, erro&&erro.message);
}
// Fluxo do link do scanner: cai na nova banca com o scan
let erroLink=null;
try{
  vm.runInContext("scanPendente="+JSON.stringify(rLink.scan)+"; origemBanca='scan'; bancaEditando=null; ir('banca')", contexto);
}catch(e){ erroLink=e; }
ok("nova banca a partir do scan renderiza com malha",
   !erroLink && elemento("app").innerHTML.includes("Nova banca a partir do scan") &&
   elemento("app").innerHTML.includes("Malha do scan"),
   erroLink&&erroLink.message);

console.log(falhas===0 ? "\nTodos os testes passaram." : "\n"+falhas+" teste(s) falharam.");
process.exit(falhas===0?0:1);
