// Subpanel ⚙ de cada tarjeta: comando run, comando install y rama de Pull propios del repo.
// Se guardan en el .txt (run en la línea del repo; "#> install:" y "#> branch:" debajo) con PUT /api/repo-cmd.
import { $, api, toast, listName, repoBy } from './core.js';
import { loadRepos } from './repos.js';

let current = null;

export function openRepoCmd(name) {
  const r = repoBy(name);
  if (!r) return;
  current = name;
  $('#repoCmdName').textContent = name;
  $('#repoCmdRun').value = r.hasCommand ? r.command : '';
  $('#repoCmdInstall').value = r.installCmd || '';
  $('#repoCmdBranch').value = r.branchPref || '';
  // El placeholder muestra lo que se usará con el campo vacío
  $('#repoCmdRun').placeholder = `vacío: "Run con" global o npm run start`;
  $('#repoCmdInstall').placeholder = `vacío: Install global (${$('#installCmd').value.trim() || 'npm install'})`;
  $('#repoCmdBranch').placeholder = `vacío: rama por defecto del remoto${r.defaultBranch ? ` (${r.defaultBranch})` : ''}`;
  $('#repoCmdError').hidden = true;
  $('#repoCmdDialog').showModal();
  $('#repoCmdRun').focus();
}

async function save() {
  const body = {
    list: listName(), repo: current,
    run: $('#repoCmdRun').value.trim(),
    install: $('#repoCmdInstall').value.trim(),
    branch: $('#repoCmdBranch').value.trim(),
  };
  try {
    await api('/api/repo-cmd', { method: 'PUT', body: JSON.stringify(body) });
    $('#repoCmdDialog').close();
    toast(`Comandos de ${current} guardados`);
    loadRepos();
  } catch (e) {
    $('#repoCmdError').textContent = e.message;
    $('#repoCmdError').hidden = false;
  }
}

$('#repoCmdSave').onclick = save;
$('#repoCmdCancel').onclick = () => $('#repoCmdDialog').close();
$('#repoCmdClear').onclick = () => {
  for (const id of ['#repoCmdRun', '#repoCmdInstall', '#repoCmdBranch']) $(id).value = '';
  $('#repoCmdRun').focus();
};
$('#repoCmdDialog').addEventListener('keydown', (ev) => {
  if (ev.key === 'Enter' && ev.target.tagName === 'INPUT') { ev.preventDefault(); save(); }
});
