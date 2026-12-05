import re

with open('assets/css/shared.css', 'r', encoding='utf-8') as f:
    content = f.read()

# Find the table section and replace it
old_section = '''/* ── TABELA ── */
.tabela-wrapper {
  width: 100%; min-width: 0; max-width: 100%;
  box-sizing: border-box;
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
}

.tabela {
  width: 100%; min-width: 0; min-width: 0; max-width: 100%;
  min-width: 600px;
  border-collapse: collapse;
  font-size: .82rem;
  box-sizing: border-box;
  table-layout: auto;
}

/* Melhorias para tabelas em dashboards */
.tabela td,
.tabela th {
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 0;
}

/* Responsividade de tabelas em dashboards */
@media (max-width: 768px) {
  .tabela {
    min-width: 100%; min-width: 0; max-width: 100%;
    font-size: .75rem;
  }

  .tabela th,
  .tabela td {
    padding: .5rem .5rem;
    font-size: .7rem;
  }
}'''

new_section = '''/* ── TABELA ── */
.tabela-wrapper {
  width: 100%;
  min-width: 0;
  max-width: 100%;
  box-sizing: border-box;
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
}

.tabela {
  width: 100%;
  min-width: 0;
  border-collapse: collapse;
  font-size: .82rem;
  box-sizing: border-box;
  table-layout: auto;
}

/* Melhorias para tabelas em dashboards */
.tabela td,
.tabela th {
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 0;
}

/* Responsividade de tabelas em dashboards */
@media (max-width: 768px) {
  .tabela {
    min-width: 100%;
    font-size: .75rem;
  }

  .tabela th,
  .tabela td {
    padding: .5rem .5rem;
    font-size: .7rem;
  }
}'''

if old_section in content:
    content = content.replace(old_section, new_section)
    with open('assets/css/shared.css', 'w', encoding='utf-8') as f:
        f.write(content)
    print('Success!')
else:
    print('Section not found exactly')
    # Try to find it
    idx = content.find('/* ── TABELA ── */')
    if idx >= 0:
        print('Found at index:', idx)
        # Print raw bytes around it to debug
        snippet = content[idx:idx+800]
        print(repr(snippet))
    else:
        print('TABELA section not found at all')