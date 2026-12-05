/* ── validacoes.js ──
   Módulo de validações brasileiras (CPF, RG, CEP, idade, etc.)
   Sem dependências externas, leve e acessível.
*/

/**
 * Valida CPF (algoritmo oficial da Receita Federal)
 * @param {string} cpf - CPF com ou sem formatação
 * @returns {boolean}
 */
export function validarCPF(cpf) {
  if (!cpf) return false;
  const nums = cpf.replace(/\D/g, '');
  if (nums.length !== 11) return false;
  if (/^(\d)\1+$/.test(nums)) return false; // todos dígitos iguais

  let soma = 0;
  for (let i = 0; i < 9; i++) soma += parseInt(nums[i]) * (10 - i);
  let resto = (soma * 10) % 11;
  if (resto === 10 || resto === 11) resto = 0;
  if (resto !== parseInt(nums[9])) return false;

  soma = 0;
  for (let i = 0; i < 10; i++) soma += parseInt(nums[i]) * (11 - i);
  resto = (soma * 10) % 11;
  if (resto === 10 || resto === 11) resto = 0;
  if (resto !== parseInt(nums[10])) return false;

  return true;
}

/**
 * Formata CPF para exibição (000.000.000-00)
 * @param {string} cpf
 * @returns {string}
 */
export function formatarCPF(cpf) {
  const nums = cpf.replace(/\D/g, '');
  return nums.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
}

/**
 * Valida RG (regras gerais - varia por estado)
 * Implementação básica: 7-9 dígitos, não todos iguais
 * @param {string} rg
 * @returns {boolean}
 */
export function validarRG(rg) {
  if (!rg) return false;
  const nums = rg.replace(/\D/g, '');
  if (nums.length < 7 || nums.length > 9) return false;
  if (/^(\d)\1+$/.test(nums)) return false;
  return true;
}

/**
 * Formata RG (genérico)
 * @param {string} rg
 * @returns {string}
 */
export function formatarRG(rg) {
  const nums = rg.replace(/\D/g, '');
  if (nums.length <= 2) return nums;
  if (nums.length <= 5) return nums.replace(/(\d{2})(\d+)/, '$1.$2');
  if (nums.length <= 8) return nums.replace(/(\d{2})(\d{3})(\d+)/, '$1.$2.$3');
  return nums.replace(/(\d{2})(\d{3})(\d{3})(\d+)/, '$1.$2.$3-$4');
}

/**
 * Valida data de nascimento e idade mínima
 * @param {string} dataStr - YYYY-MM-DD
 * @param {number} idadeMinima - padrão 18
 * @returns {{valido: boolean, idade: number, erro?: string}}
 */
export function validarDataNascimento(dataStr, idadeMinima = 18) {
  if (!dataStr) return { valido: false, idade: 0, erro: 'Data obrigatória' };

  const partes = dataStr.split('-');
  if (partes.length !== 3) return { valido: false, idade: 0, erro: 'Formato inválido (YYYY-MM-DD)' };

  const ano = parseInt(partes[0], 10);
  const mes = parseInt(partes[1], 10) - 1;
  const dia = parseInt(partes[2], 10);

  const data = new Date(ano, mes, dia);
  if (data.getFullYear() !== ano || data.getMonth() !== mes || data.getDate() !== dia) {
    return { valido: false, idade: 0, erro: 'Data inexistente' };
  }

  const hoje = new Date();
  if (data > hoje) return { valido: false, idade: 0, erro: 'Data futura não permitida' };

  let idade = hoje.getFullYear() - ano;
  const mesAtual = hoje.getMonth();
  const diaAtual = hoje.getDate();
  if (mesAtual < mes || (mesAtual === mes && diaAtual < dia)) idade--;

  if (idade < idadeMinima) return { valido: false, idade, erro: `Idade mínima: ${idadeMinima} anos` };
  if (idade > 120) return { valido: false, idade, erro: 'Idade inválida' };

  return { valido: true, idade };
}

/**
 * Formata data para DD/MM/YYYY
 * @param {string} dataStr - YYYY-MM-DD
 * @returns {string}
 */
export function formatarDataBR(dataStr) {
  const [ano, mes, dia] = dataStr.split('-');
  return `${dia}/${mes}/${ano}`;
}

/**
 * Busca CEP na ViaCEP (gratuita, sem chave)
 * @param {string} cep - 8 dígitos
 * @returns {Promise<{sucesso: boolean, dados?: object, erro?: string}>}
 */
export async function buscarCEP(cep) {
  const nums = cep.replace(/\D/g, '');
  if (nums.length !== 8) return { sucesso: false, erro: 'CEP deve ter 8 dígitos' };

  try {
    const resp = await fetch(`https://viacep.com.br/ws/${nums}/json/`);
    if (!resp.ok) throw new Error('Erro na requisição');
    const data = await resp.json();
    if (data.erro) return { sucesso: false, erro: 'CEP não encontrado' };

    return {
      sucesso: true,
      dados: {
        logradouro: data.logradouro || '',
        bairro: data.bairro || '',
        localidade: data.localidade || '',
        uf: data.uf || '',
        complemento: data.complemento || '',
        ibge: data.ibge || ''
      }
    };
  } catch (e) {
    return { sucesso: false, erro: 'Falha ao consultar CEP' };
  }
}

/**
 * Formata CEP para 00000-000
 * @param {string} cep
 * @returns {string}
 */
export function formatarCEP(cep) {
  const nums = cep.replace(/\D/g, '');
  return nums.replace(/(\d{5})(\d{3})/, '$1-$2');
}

/**
 * Valida telefone brasileiro (celular com 9 dígitos + DDD)
 * @param {string} tel
 * @returns {boolean}
 */
export function validarTelefone(tel) {
  if (!tel) return false;
  const nums = tel.replace(/\D/g, '');
  return nums.length === 11 && nums[2] === '9'; // (DD) 9xxxx-xxxx
}

/**
 * Formata telefone para (DD) 9xxxx-xxxx
 * @param {string} tel
 * @returns {string}
 */
export function formatarTelefone(tel) {
  const nums = tel.replace(/\D/g, '');
  if (nums.length !== 11) return tel;
  return `(${nums.slice(0,2)}) ${nums.slice(2,7)}-${nums.slice(7)}`;
}

/**
 * Valida e-mail (RFC 5322 simplificado)
 * @param {string} email
 * @returns {boolean}
 */
export function validarEmail(email) {
  if (!email) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/**
 * Gera matrícula automática
 * @returns {string}
 */
export function gerarMatricula() {
  const ano = new Date().getFullYear();
  const rand = Math.floor(Math.random() * 90000 + 10000);
  return `MAT-${ano}-${rand}`;
}

/**
 * Validação completa do formulário de cadastro
 * @param {HTMLFormElement} form
 * @returns {Promise<{valido: boolean, dados: object, erros: string[]}>}
 */
export async function validarFormularioCadastro(form) {
  const erros = [];
  const dados = {};

  // Nome
  const nome = form.querySelector('#cad-nome')?.value?.trim();
  if (!nome || nome.length < 3) erros.push('Nome completo (mín. 3 caracteres)');
  dados.nome = nome;

  // E-mail
  const email = form.querySelector('#cad-email')?.value?.trim();
  if (!validarEmail(email)) erros.push('E-mail inválido');
  dados.email = email;

  // CPF
  const cpf = form.querySelector('#cad-cpf')?.value?.trim();
  if (!validarCPF(cpf)) erros.push('CPF inválido');
  dados.cpf = cpf.replace(/\D/g, '');

  // RG
  const rg = form.querySelector('#cad-rg')?.value?.trim();
  if (rg && !validarRG(rg)) erros.push('RG inválido');
  dados.rg = rg.replace(/\D/g, '');

  // Data nascimento
  const dataNasc = form.querySelector('#cad-nascimento')?.value;
  const validacaoNasc = validarDataNascimento(dataNasc, 16); // idade mínima 16 para cursos
  if (!validacaoNasc.valido) erros.push(validacaoNasc.erro);
  dados.data_nascimento = dataNasc;

  // CEP
  const cep = form.querySelector('#cad-cep')?.value?.trim();
  if (cep) {
    const cepValido = await buscarCEP(cep);
    if (!cepValido.sucesso) erros.push('CEP inválido ou não encontrado');
    else Object.assign(dados, cepValido.dados);
  }
  dados.cep = cep.replace(/\D/g, '');

  // Endereço (preenchido pelo CEP ou manual)
  dados.logradouro = form.querySelector('#cad-logradouro')?.value?.trim() || '';
  dados.numero = form.querySelector('#cad-numero')?.value?.trim() || '';
  dados.complemento = form.querySelector('#cad-complemento')?.value?.trim() || '';
  dados.bairro = form.querySelector('#cad-bairro')?.value?.trim() || '';
  dados.cidade = form.querySelector('#cad-cidade')?.value?.trim() || '';
  dados.uf = form.querySelector('#cad-uf')?.value?.trim() || '';

  // Telefone
  const telefone = form.querySelector('#cad-telefone')?.value?.trim();
  if (telefone && !validarTelefone(telefone)) erros.push('Telefone inválido (use (DD) 9xxxx-xxxx)');
  dados.telefone = telefone.replace(/\D/g, '');

  // Curso
  const curso = form.querySelector('#cad-curso')?.value;
  if (!curso) erros.push('Selecione um curso');
  dados.curso_id = curso;

  // Senhas
  const senha = form.querySelector('#cad-senha')?.value;
  const confirmar = form.querySelector('#cad-confirmar')?.value;
  if (!senha || senha.length < 8) erros.push('Senha com mínimo 8 caracteres');
  if (senha !== confirmar) erros.push('Senhas não coincidem');

  return { valido: erros.length === 0, dados, erros };
}