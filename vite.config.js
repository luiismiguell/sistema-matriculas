import { defineConfig } from 'vite';
import { resolve } from 'path';

export default defineConfig({
  root: '.',
  publicDir: '.',
  resolve: {
    alias: {
      '@': resolve('.', 'assets')
    }
  },
  server: {
    port: 3000,
    strictPort: true,
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Resource-Policy': 'same-origin'
    }
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        main: resolve('.', 'index.html'),
        login: resolve('.', 'pages', 'login.html'),
        cadastro: resolve('.', 'pages', 'cadastro.html'),
        dashboard_aluno: resolve('.', 'pages', 'dashboard-aluno.html'),
        dashboard_admin: resolve('.', 'pages', 'dashboard-admin.html'),
        matricula: resolve('.', 'pages', 'matricula.html'),
        // plano_estudos: resolve('.', 'pages', 'plano-estudos.html'),
        horario: resolve('.', 'pages', 'horario.html'),
        perfil: resolve('.', 'pages', 'perfil.html'),
        gestao_cursos: resolve('.', 'pages', 'gestao-cursos.html'),
        gestao_disciplinas: resolve('.', 'pages', 'gestao-disciplinas.html'),
        reporte_matricula: resolve('.', 'pages', 'reporte-matricula.html')
      }
    }
  }
});
