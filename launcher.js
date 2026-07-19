// Bootstrap do Shift Studio.
// Sobe o app imediatamente (janela abre rapido) e verifica atualizacao no GitHub
// em segundo plano. Se houver novidade, os arquivos sao baixados e passam a valer
// no proximo inicio do app (sem reinstalar o .exe).
const srv = require('./server.js');
srv.startServer();

require('./updater').checkAndApply()
  .then(r => {
    if (r && r.updated) {
      console.log('Atualizacao baixada:', r.files.join(', '));
      srv.setUpdatePending(r.files);
    }
  })
  .catch(() => { /* offline ou erro: segue com a versao local */ });
