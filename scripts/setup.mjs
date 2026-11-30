import { createRequire } from 'node:module';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import readline from 'node:readline';
import { Writable } from 'node:stream';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const order = ['01_tables.sql','02_schemas.sql','migrations/01_factura_sequence.sql','05_functions.sql','03_procedures.sql','04_triggers.sql','06_views.sql','07_security.sql'];
export function databaseName(name) {
  if (!/^OrigenesSV(?:_[A-Za-z0-9]{1,48})?$/i.test(name)) throw new Error('Usa OrigenesSV o un nombre como OrigenesSV_Dev2 (letras y numeros).');
  return name;
}
export function sqlBatches(source, name) {
  databaseName(name);
  const lines = source.replace(/^\uFEFF/, '').split(/\r?\n/);
  const out = []; let batch = [];
  const flush = () => {
    const sql = batch.join('\n').trim();
    if (sql) out.push(sql.replace(/^(\s*(?:CREATE\s+DATABASE|USE)\s+)(?:OrigenesSV|origenes_sv)\b/gim, (_, prefix) => prefix + name));
    batch = [];
  };
  for (const line of lines) {
    if (/^\s*:ON\s+ERROR\s+EXIT\s*$/i.test(line)) continue; // runner stops on first SQL error
    if (/^\s*GO\s*(?:--.*)?$/i.test(line)) { flush(); continue; }
    if (/^\s*(?::|GO\s+\d+\b|!!)/i.test(line)) throw new Error('Directiva SQLCMD no soportada. Revisa el script antes de instalar.');
    batch.push(line);
  }
  flush(); return out;
}
export async function runBatches(files, execute, report = () => {}) {
  for (const {file, batches} of files) {
    report(file);
    for (let i=0;i<batches.length;i++) {
      try { await execute(batches[i]); } catch (err) { throw new Error(`${file}, lote ${i+1}: ${err.message}`, {cause:err}); }
    }
  }
}
const ident = s => '[' + s.replaceAll(']',']]') + ']';
const literal = s => "N'" + s.replaceAll("'","''") + "'";
export const preflightSql = name => `SELECT DB_ID(${literal(databaseName(name))}) AS dbid, IS_SRVROLEMEMBER('sysadmin') AS admin;`;
const password = () => `Osv!aA7_${randomBytes(20).toString('hex')}`;
const backendEnv = (name, login, pass, jwt) => `NODE_ENV=development\nPORT=3000\nCORS_ORIGIN=http://127.0.0.1:5173\nDB_HOST=127.0.0.1\nDB_PORT=1434\nDB_NAME=${name}\nDB_USER=${login}\nDB_PASSWORD=${pass}\nDB_ENCRYPT=true\nDB_TRUST_SERVER_CERTIFICATE=true\nJWT_SECRET=${jwt}\nJWT_SESSION_MINUTES=480\n`;
const frontendEnv = 'VITE_API_URL=/api\nVITE_USE_MOCK=false\n';
function promptInterface() {
  let muted = false;
  const output = new Writable({write(chunk, encoding, done) { if (!muted) process.stdout.write(chunk, encoding); done(); }});
  const rl = readline.createInterface({input:process.stdin,output,terminal:true});
  rl.on('SIGINT', () => { rl.close(); process.exit(130); });
  return {close:()=>rl.close(), ask:(question, secret=false)=>new Promise((resolve,reject)=>{
    if (secret) { process.stdout.write(question); muted=true; }
    const onClose=()=>reject(new Error('Entrada cancelada.'));
    rl.once('close',onClose);
    rl.question(secret?'':question, answer=>{rl.removeListener('close',onClose); if(secret){muted=false;process.stdout.write('\n');} resolve(answer);});
  })};
}
function seed(hash) { return `SET NOCOUNT ON; SET XACT_ABORT ON;
BEGIN TRY
 BEGIN TRANSACTION;
 DECLARE @sucursal INT,@cargo INT,@empleado INT;
 IF EXISTS (SELECT 1 FROM seguridad.usuario) THROW 51000, 'La base ya contiene usuarios.',1;
 INSERT INTO catalogo.sucursal (nombre,departamento,correo) VALUES ('Sucursal Demo Local','San Salvador','sucursal-demo@origenes.test');
 SET @sucursal=SCOPE_IDENTITY();
 INSERT INTO rrhh.cargo_empleado (nombre_cargo,descripcion) VALUES ('Administrador','Cargo de prueba local');
 SET @cargo=SCOPE_IDENTITY();
 INSERT INTO rrhh.empleado (nombre,dui,correo,id_cargo,fecha_ingreso,salario_mensual) VALUES ('Administrador demo local','00000000-0','admin@origenes.test',@cargo,CAST(GETDATE() AS DATE),600.00);
 SET @empleado=SCOPE_IDENTITY();
 INSERT INTO rrhh.asignacion_sucursal (fecha_asignacion,activa,id_sucursal,id_empleado) VALUES (CAST(GETDATE() AS DATE),1,@sucursal,@empleado);
 INSERT INTO caja.caja (numero_caja,abierta,id_sucursal) VALUES (1,1,@sucursal);
 EXEC seguridad.sp_crear_usuario @correo='admin@origenes.test',@password_hash=${literal(hash)},@rol='ADMIN',@id_sucursal=@sucursal,@id_empleado=@empleado;
 COMMIT TRANSACTION;
END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION; THROW; END CATCH;`; }
function openConnection(Connection, user, pass, database) {
  return new Promise((resolve,reject)=>{
    const conn = new Connection({server:'127.0.0.1',authentication:{type:'default',options:{userName:user,password:pass}},options:{port:1434,database,encrypt:true,trustServerCertificate:true,connectTimeout:15000,requestTimeout:120000}});
    conn.on('error',()=>{}); // requests/connect report their own errors
    conn.connect(err=>{if(err){conn.close();reject(err);}else resolve(conn);});
  });
}
function execute(conn, Request, sql) {
  return new Promise((resolve,reject)=>{
    const rows=[];
    const req = new Request(sql,err=>err?reject(err):resolve(rows));
    req.on('row',columns=>rows.push(Object.fromEntries(columns.map(c=>[c.metadata.colName,c.value]))));
    conn.execSqlBatch(req);
  });
}
async function main() {
  if (!process.stdin.isTTY) throw new Error('Ejecuta npm run setup en una terminal interactiva de VS Code.');
  const backendFile=path.join(root,'apps/backend/.env');
  const frontendFile=path.join(root,'apps/frontend/.env');
  if (existsSync(backendFile)) {
    console.log('Ya existe apps/backend/.env. No se modificara ni la base ni las credenciales. Si tu instalacion funciona, usa npm run dev. Para una instalacion nueva, usa una copia limpia del repositorio con otro nombre de base.');
    return;
  }
  const require = createRequire(path.join(root,'apps/backend/package.json'));
  let Connection,Request,bcrypt;
  try { ({Connection,Request}=require('tedious')); bcrypt=require('bcryptjs'); } catch { throw new Error('Primero ejecuta npm install desde la raiz.'); }
  console.log('Orígenes SV — instalacion local (SQL Server Docker 127.0.0.1:1434)');
  console.log('Solo crea una base nueva. No actualiza ni elimina bases existentes.');
  const ui=promptInterface(); let admin, service, name; let started=false; const secrets=[];
  try {
    name=databaseName((await ui.ask('Nombre de la base [OrigenesSV_Dev]: ')).trim() || 'OrigenesSV_Dev');
    const files=order.map(file=>({file,batches:sqlBatches(readFileSync(path.join(root,'database',file),'utf8'),name)}));
    const user=(await ui.ask('Usuario SQL administrador [sa]: ')).trim() || 'sa';
    const pass=await ui.ask('Contraseña SQL (no se muestra): ',true); secrets.push(pass);
    if (!pass) throw new Error('La contraseña SQL no puede estar vacia.');
    admin=await openConnection(Connection,user,pass,'master');
    const run=sql=>execute(admin,Request,sql);
    const existing=await run(preflightSql(name));
    if (existing[0]?.admin!==1) throw new Error('Se requiere una cuenta SQL administradora (sysadmin) para instalar.');
    if (existing[0]?.dbid!=null) throw new Error(`La base ${name} ya existe. No se modifico. Usa otro nombre o configura tu base existente manualmente.`);
    const serviceUser=`origenes_local_${randomBytes(8).toString('hex')}`;
    const servicePass=password(), demoPass=password(), jwt=randomBytes(48).toString('hex');
    secrets.push(servicePass,demoPass,jwt);
    const hash=await bcrypt.hash(demoPass,12); secrets.push(hash);
    if (!await bcrypt.compare(demoPass,hash)) throw new Error('No se pudo verificar la clave demo.');
    if ((await ui.ask(`Se creara ${name} con datos ficticios locales. Escribe SI para continuar: `)).trim().toUpperCase()!=='SI') { console.log('Cancelado.'); return; }
    started=true;
    await runBatches(files,run,file=>console.log(`Instalando ${file}...`));
    const current=await run('SELECT DB_NAME() AS nombre;');
    if (current[0]?.nombre?.toLowerCase()!==name.toLowerCase()) throw new Error('La conexion no quedo en la base esperada.');
    console.log('Creando datos de prueba...');
    await run(seed(hash));
    console.log('Creando cuenta SQL de servicio...');
    await run('USE master;');
    await run(`CREATE LOGIN ${ident(serviceUser)} WITH PASSWORD=${literal(servicePass)}, DEFAULT_DATABASE=${ident(name)}, CHECK_POLICY=ON, CHECK_EXPIRATION=OFF;`);
    await run(`USE ${ident(name)};`);
    await run(`CREATE USER ${ident(serviceUser)} FOR LOGIN ${ident(serviceUser)}; ALTER ROLE rol_aplicacion ADD MEMBER ${ident(serviceUser)};`);
    service=await openConnection(Connection,serviceUser,servicePass,name);
    const sr=sql=>execute(service,Request,sql);
    const rows=await sr("EXEC seguridad.sp_obtener_credencial @correo='admin@origenes.test';");
    if (!rows[0] || !await bcrypt.compare(demoPass,rows[0].password_hash)) throw new Error('No se pudo verificar el usuario demo con la cuenta de servicio.');
    await sr('SELECT TOP (1) id_usuario,correo,rol,id_sucursal,id_empleado,activo FROM seguridad.usuario;');
    await sr('SELECT TOP (1) id_caja FROM caja.caja;');
    const tokenHash=randomBytes(32).toString('hex');
    await sr(`EXEC seguridad.sp_crear_sesion @id_usuario=${Number(rows[0].id_usuario)},@token_hash=${literal(tokenHash)},@minutos=1;`);
    await sr(`EXEC seguridad.sp_cerrar_sesion @token_hash=${literal(tokenHash)};`);
    console.log('Correo demo: admin@origenes.test');
    console.log(`Contraseña demo (guardala en privado): ${demoPass}`);
    if (!existsSync(frontendFile)) writeFileSync(frontendFile,frontendEnv,{flag:'wx',mode:0o600});
    else console.log('Se conservo apps/frontend/.env. Verifica VITE_API_URL=/api y VITE_USE_MOCK=false.');
    writeFileSync(backendFile,backendEnv(name,serviceUser,servicePass,jwt),{flag:'wx',mode:0o600});
    console.log('\nInstalacion SQL comprobada. Ejecuta npm run dev.');
    console.log('Solo para desarrollo local. No compartas tus .env.');
  } catch(err) {
    let message=String(err.message||err);
    for(const secret of secrets.filter(Boolean)) message=message.split(secret).join('[oculto]');
    console.error('Setup detenido:',message);
    if(started) console.error(`Puede haber quedado una instalacion parcial de ${name} o una cuenta SQL creada. No se eliminara nada automaticamente. Revisa en SSMS; para reintentar usa otra base nueva.`);
    process.exitCode=1;
  } finally { ui.close(); service?.close(); admin?.close(); }
}
if (process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) main().catch(err=>{console.error('Setup detenido:',err.message);process.exitCode=1;});
