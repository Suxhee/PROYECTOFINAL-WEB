const env = require('./src/config/env');  //validaciones de variables de entorno *D*
const app = require('./src/app'); //configuracion de express
const { sequelize } = require('./src/models');//conexion a la base de datos *S*

const PORT = env.PORT || 3000;


//Conecta la base de datos y luego inicia el servidor
const iniciar = async () => {
  try {
    await sequelize.authenticate(); //prueba la conexion
    console.log('✔ Se ha conectado a la base de datos exitosamente');

    await sequelize.sync(); //crea tablas que falten
    console.log('✔ Los modelos se han sincronizado');

    const servidor = app.listen(PORT, () => { //se abre el servidor
      console.log(`✔ API Origenes SV en http://localhost:${PORT}`);
    });

    // Cierre del programa
    const apagar = (signal) => {
      console.log(`\n${signal} recibido, cerrando servidor...`);
      servidor.close(async () => {
        await sequelize.close();
        process.exit(0);
      });
    };
    process.on('SIGINT', () => apagar('SIGINT')); //apaga con ctrl+c
    process.on('SIGTERM', () => apagar('SIGTERM'));//apagado desde el sistema
  } catch (error) {
    console.error('✖ No se pudo iniciar el servidor:', error);
    process.exit(1);//error al iniciar el programa
  }
};

//evita que una promesa tire el servidor sin dejar evidencia
process.on('unhandledRejection', (reason) => {
  console.error('Promesa rechazada sin manejar:', reason);
});

iniciar();
