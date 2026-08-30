/* ================== ĐĂNG NHẬP / ĐĂNG KÝ (Firebase Authentication + Firestore) ================== */
const firebaseConfig = {
  apiKey: "AIzaSyC7uhZf-3Fu4OsdHcvSmTECnN761YouLZ4",
  authDomain: "tienghancocham-1bd93.firebaseapp.com",
  projectId: "tienghancocham-1bd93",
  storageBucket: "tienghancocham-1bd93.firebasestorage.app",
  messagingSenderId: "40234579680",
  appId: "1:40234579680:web:653280ebfe316c00b78285",
  measurementId: "G-YVQ0CL2Y84"
};

firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.firestore();

let authMode = 'login'; // 'login' | 'signup'

function setAuthMode(mode){
  authMode = mode;
  document.getElementById('authTabLogin').classList.toggle('active', mode==='login');
  document.getElementById('authTabSignup').classList.toggle('active', mode==='signup');
  document.getElementById('authPassword2').style.display = mode==='signup' ? 'block' : 'none';
  document.getElementById('authSubmitBtn').textContent = mode==='login' ? 'Đăng nhập' : 'Đăng ký';
  document.getElementById('authForgotBtn').style.display = mode==='login' ? 'block' : 'none';
  document.getElementById('authError').textContent = '';
}
window.setAuthMode = setAuthMode;

function showAuthError(err){
  const box = document.getElementById('authError');
  const map = {
    'auth/invalid-email': 'Email không hợp lệ.',
    'auth/missing-password': 'Vui lòng nhập mật khẩu.',
    'auth/user-not-found': 'Tài khoản không tồn tại. Bạn có thể bấm "Đăng ký" để tạo tài khoản mới.',
    'auth/wrong-password': 'Sai mật khẩu.',
    'auth/invalid-credential': 'Email hoặc mật khẩu không đúng.',
    'auth/email-already-in-use': 'Email này đã có tài khoản. Hãy bấm "Đăng nhập".',
    'auth/weak-password': 'Mật khẩu quá ngắn — cần ít nhất 6 ký tự.',
    'auth/network-request-failed': 'Lỗi kết nối mạng. Kiểm tra internet rồi thử lại.',
    'auth/too-many-requests': 'Bạn thử sai quá nhiều lần. Vui lòng chờ một chút rồi thử lại.'
  };
  box.textContent = (err && map[err.code]) || (err && err.message) || 'Có lỗi xảy ra, vui lòng thử lại.';
}

function submitAuth(){
  const email = document.getElementById('authEmail').value.trim();
  const pw = document.getElementById('authPassword').value;
  const pw2 = document.getElementById('authPassword2').value;
  const errBox = document.getElementById('authError');
  errBox.textContent = '';
  if(!email || !pw){ errBox.textContent = 'Vui lòng nhập đầy đủ email và mật khẩu.'; return; }
  const btn = document.getElementById('authSubmitBtn');
  btn.disabled = true; btn.textContent = 'Đang xử lý...';
  const reset = function(){ btn.disabled = false; setAuthMode(authMode); };
  if(authMode === 'signup'){
    if(pw !== pw2){ errBox.textContent = 'Mật khẩu nhập lại không khớp.'; reset(); return; }
    auth.createUserWithEmailAndPassword(email, pw)
      .catch(function(err){ showAuthError(err); reset(); });
  } else {
    auth.signInWithEmailAndPassword(email, pw)
      .catch(function(err){ showAuthError(err); reset(); });
  }
}
window.submitAuth = submitAuth;

function forgotPassword(){
  const email = document.getElementById('authEmail').value.trim();
  const errBox = document.getElementById('authError');
  if(!email){ errBox.textContent = 'Nhập email của bạn vào ô trên rồi bấm "Quên mật khẩu?" lại.'; return; }
  auth.sendPasswordResetEmail(email).then(function(){
    errBox.style.color = 'var(--correct, #3a7d44)';
    errBox.textContent = 'Đã gửi email đặt lại mật khẩu. Kiểm tra hộp thư của bạn nhé.';
  }).catch(function(err){
    errBox.style.color = '';
    showAuthError(err);
  });
}
window.forgotPassword = forgotPassword;

function doLogout(){
  auth.signOut();
}
window.doLogout = doLogout;

let cloudSaveTimer = null;
window.saveProgressToCloud = function(progressObj){
  const user = auth.currentUser;
  if(!user) return;
  clearTimeout(cloudSaveTimer);
  cloudSaveTimer = setTimeout(function(){
    db.collection('progress').doc(user.uid).set(progressObj).catch(function(e){
      console.error('Lỗi lưu tiến độ lên Firestore:', e);
    });
  }, 800);
};

auth.onAuthStateChanged(function(user){
  const authScreen = document.getElementById('authScreen');
  const appShell = document.getElementById('appShell');
  const userBadge = document.getElementById('userBadge');
  if(user){
    authScreen.style.display = 'none';
    appShell.style.display = '';
    userBadge.style.display = 'flex';
    document.getElementById('userEmail').textContent = user.email;
    db.collection('progress').doc(user.uid).get().then(function(doc){
      window.startApp(doc.exists ? doc.data() : {});
    }).catch(function(){
      window.startApp({});
    });
  } else {
    appShell.style.display = 'none';
    userBadge.style.display = 'none';
    authScreen.style.display = 'flex';
    document.getElementById('authEmail').value = '';
    document.getElementById('authPassword').value = '';
    document.getElementById('authPassword2').value = '';
    document.getElementById('authError').textContent = '';
  }
});
