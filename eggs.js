// Easter eggs. The words are all up here so you can change them.
(function () {
  var IMAGES = 'https://gregdodge.github.io/sf/images/';

  window.EGG_LINES = {
    noPizza: 'I find your lack of slices disturbing',
    oneStar: 'This slice has failed me for the last time'
  };

  // typing any of these into a search box opens the Vader page
  window.isVaderWord = function (s) {
    return /^(darth( vader)?|vader|dark side)$/i.test(String(s || '').trim());
  };

  // little Vader pop-up at the bottom of the screen; tap it to close, or it leaves by itself
  window.vaderSays = function (line) {
    var old = document.getElementById('vader-toast');
    if (old) old.remove();
    // on phones the keyboard covers the bottom of the screen, so put it away and show the pop-up in the middle
    var phone = window.innerWidth <= 800;
    if (phone && document.activeElement && document.activeElement.blur) document.activeElement.blur();
    var box = document.createElement('div');
    box.id = 'vader-toast';
    box.setAttribute('role', 'status');
    box.style.cssText = 'position:fixed;left:50%;' + (phone ? 'top:50%;transform:translate(-50%,-50%);' : 'bottom:20px;transform:translateX(-50%);') + 'z-index:3000;' +
      'display:flex;align-items:center;gap:14px;max-width:92vw;padding:10px 18px 10px 10px;' +
      'background:#111;color:#fff;border-radius:8px;box-shadow:0 4px 16px rgba(0,0,0,.4);' +
      'font:bold 14px Tahoma,sans-serif;cursor:pointer;';
    var img = document.createElement('img');
    img.src = IMAGES + 'vader.gif';
    img.alt = '';
    img.style.cssText = 'height:84px;width:auto;border-radius:4px;display:block;';
    var text = document.createElement('span');
    text.textContent = line;
    box.appendChild(img);
    box.appendChild(text);
    box.onclick = function () { box.remove(); };
    document.body.appendChild(box);
    setTimeout(function () { if (box.parentNode) box.remove(); }, 7000);
  };
})();