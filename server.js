'use strict';

const express = require('express');
const path = require('node:path');

const app = express();
app.disable('x-powered-by');

// 앱마다 독립된 URL을 사용해 같은 이름의 css, js 폴더가 섞이지 않도록 한다.
// HTML 파일명으로 이동하면 매니페스트의 시작 주소와 상대 경로도 일치한다.
const hangul = '/game/hangul-play/hangulplay.html';
const face = '/face-line/faceline.html';
app.get(['/game/hangul-play', '/game/hangul-play/hangul-play.html', '/hangulplay.html', '/hangul-play/hangul-play.html', '/hangul-play', '/hangul-play.html', encodeURI('/한글놀이.html'), encodeURI('/hangul-play/한글놀이.html')], (req, res) => res.redirect(hangul));
app.get(['/face-line', '/faceline.html'], (req, res) => res.redirect(face));

// 저장소 전체를 공개하지 않고 실행에 필요한 디렉터리만 제공한다.
function serve(folder) {
  return express.static(path.join(__dirname, folder), {
    index: false,
    redirect: false,
    setHeaders(res, file) {
      if (file.endsWith('.wasm')) res.type('application/wasm');
      if (file.endsWith('.mjs')) res.type('text/javascript');
    }
  });
}

app.use(['/game/hangul-play/app', '/hangul-play/app'], serve('game/hangul-play/app'));
app.use(['/game/hangul-play', '/hangul-play'], serve('game/hangul-play/public'));
app.use('/face-line', serve('face-line/public'));

// 메인 페이지와 공용 정적 파일은 각 앱의 전용 경로 뒤에서 제공한다.
app.use(express.static(path.join(__dirname, 'public')));

if (require.main === module) {
  // 공유기에 등록한 PC의 고정 Wi-Fi 주소. 다른 네트워크에서는 HOST로 변경할 수 있다.
  const host = process.env.HOST || '192.168.0.9';
  const port = Number(process.env.PORT || 8080);
  app.listen(port, host, (error) => {
    if (error) {
      console.error('서버 실행 실패', error.message);
      process.exitCode = 1;
      return;
    }
    console.log('메인 화면  http://' + host + ':' + port + '/');
    console.log('한글 놀이  http://' + host + ':' + port + '/game/hangul-play/');
    console.log('얼굴 편집  http://' + host + ':' + port + '/face-line/');
  });
}

module.exports = app;