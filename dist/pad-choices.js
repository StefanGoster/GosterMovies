/* Gamepad confirmation must be deliberate: cycling a source by one step
   could otherwise tear down a playing stream on every controller press. */
(() => {
  window.gmPadChoice = (select) => {
    if (!select.matches('#playerDialog select,#detailPlayback select,#pcSettingsDialog select')) return false;
    let modal = document.getElementById('padChoices');
    if (!modal) {
      modal = document.createElement('dialog');
      modal.id = 'padChoices';
      modal.setAttribute('aria-labelledby', 'padChoiceTitle');
      document.body.append(modal);
    }
    const title = document.createElement('h2');
    title.id = 'padChoiceTitle';
    title.textContent =
      {
        playerAudio: 'Audio',
        playerSource: 'Source',
        playerQuality: 'Playback quality',
        playerData: 'Data use on this device',
        playData: 'Data use on this device',
        playQuality: 'Quality',
        playPicture: 'Picture range',
        playSound: 'Source audio',
        playerSubtitles: 'Subtitles',
        downloadMode: 'Automatic downloads',
      }[select.id] || 'Keep cached files';
    const cancel = document.createElement('button');
    cancel.textContent = 'Back';
    cancel.onclick = () => modal.close();
    const top = document.createElement('header');
    top.append(title, cancel);
    modal.replaceChildren(top);
    let chosen;
    for (const option of select.options) {
      if (option.disabled || option.closest('optgroup[disabled]')) continue;
      const row = document.createElement('button');
      row.type = 'button';
      row.textContent = option.text;
      row.setAttribute('aria-pressed', String(option.selected));
      if (option.selected) chosen = row;
      row.onclick = () => {
        modal.close();
        if (!select.isConnected || select.disabled || select.value === option.value) return;
        select.value = option.value;
        select.dispatchEvent(new Event('input', { bubbles: true }));
        select.dispatchEvent(new Event('change', { bubbles: true }));
      };
      modal.append(row);
    }
    modal.showModal();
    const target = chosen || cancel;
    target.focus();
    target.scrollIntoView({ block: 'center' });
    return true;
  };
})();
