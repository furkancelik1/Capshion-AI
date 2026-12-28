// ─── Sunucu tarafı çeviriler (İspanyolca, Portekizce) ──────────────────────
// Hata mesajları kodda Türkçe yazılır; Accept-Language'e göre bu tablolarla çevrilir.
// İngilizce tablo server.js içindeki EN_ERRORS'tır.

const ES_ERRORS = {
  "Çok fazla istek. Lütfen daha sonra tekrar deneyin.": "Demasiadas solicitudes. Inténtalo de nuevo más tarde.",
  "E-posta ve şifre zorunludur.": "El correo y la contraseña son obligatorios.",
  "Şifre en az 6 karakter olmalıdır.": "La contraseña debe tener al menos 6 caracteres.",
  "Bu e-posta adresi zaten kayıtlı.": "Este correo ya está registrado.",
  "Sunucu hatası. Lütfen daha sonra tekrar deneyin.": "Error del servidor. Inténtalo de nuevo más tarde.",
  "E-posta veya şifre hatalı.": "Correo o contraseña incorrectos.",
  "Sağlayıcı veya kimlik bilgisi eksik.": "Faltan el proveedor o las credenciales.",
  "Giriş doğrulanamadı. Lütfen tekrar deneyin.": "No se pudo verificar el inicio de sesión. Inténtalo de nuevo.",
  "Profil bulunamadı.": "No se encontró el perfil.",
  "Sunucu hatası.": "Error del servidor.",
  "Satın alma senkronize edilemedi.": "No se pudo sincronizar tu compra.",
  "En az bir görsel gereklidir.": "Se necesita al menos una imagen.",
  "En az bir görsel (base64) gereklidir.": "Se necesita al menos una imagen.",
  "Kullanıcı bulunamadı.": "No se encontró el usuario.",
  "Yetersiz kredi. Lütfen kredi yükleyin.": "No tienes suficientes créditos. Recarga créditos.",
  "Altyazı oluşturulamadı.": "No se pudieron generar las descripciones.",
  "Hesap bulunamadı.": "No se encontró la cuenta.",
  "Apple ile yeniden doğrulama gerekiyor.": "Vuelve a iniciar sesión con Apple para continuar.",
  "Hesap silinemedi. Lütfen tekrar dene.": "No se pudo eliminar tu cuenta. Inténtalo de nuevo.",
  "Geçersiz görsel verisi.": "Datos de imagen no válidos.",
  "Şu anda açıklama oluşturulamadı. Lütfen tekrar dene.": "No se pudieron generar descripciones ahora. Inténtalo de nuevo.",
  "Geçersiz oturum.": "Sesión no válida.",
  "Oturum bulunamadı.": "No se encontró la sesión.",
  "Geçersiz geri bildirim.": "Comentario no válido.",
  "Geçersiz tercih.": "Preferencia no válida.",
  "Misafir oturumu başlatılamadı.": "No se pudo iniciar la sesión de invitado.",
  "Başlık düzenlenemedi. Lütfen tekrar deneyin.": "No se pudo editar la descripción. Inténtalo de nuevo.",
  "Geçersiz istek.": "Solicitud no válida.",
  "Davet kodu bulunamadı.": "No se encontró el código de invitación.",
  "Davet kodu için önce hesap oluştur.": "Crea una cuenta primero para usar un código de invitación.",
  "Davet kodu yalnızca yeni hesaplarda kullanılabilir.": "Los códigos de invitación solo se pueden usar en cuentas nuevas.",
  "Kendi davet kodunu kullanamazsın.": "No puedes usar tu propio código de invitación.",
  "Zaten bir davet kodu kullandın.": "Ya usaste un código de invitación.",
};

const PT_ERRORS = {
  "Çok fazla istek. Lütfen daha sonra tekrar deneyin.": "Muitas solicitações. Tente de novo mais tarde.",
  "E-posta ve şifre zorunludur.": "E-mail e senha são obrigatórios.",
  "Şifre en az 6 karakter olmalıdır.": "A senha deve ter pelo menos 6 caracteres.",
  "Bu e-posta adresi zaten kayıtlı.": "Este e-mail já está cadastrado.",
  "Sunucu hatası. Lütfen daha sonra tekrar deneyin.": "Erro no servidor. Tente de novo mais tarde.",
  "E-posta veya şifre hatalı.": "E-mail ou senha incorretos.",
  "Sağlayıcı veya kimlik bilgisi eksik.": "Faltam o provedor ou as credenciais.",
  "Giriş doğrulanamadı. Lütfen tekrar deneyin.": "Não foi possível verificar o login. Tente de novo.",
  "Profil bulunamadı.": "Perfil não encontrado.",
  "Sunucu hatası.": "Erro no servidor.",
  "Satın alma senkronize edilemedi.": "Não foi possível sincronizar sua compra.",
  "En az bir görsel gereklidir.": "É necessária pelo menos uma imagem.",
  "En az bir görsel (base64) gereklidir.": "É necessária pelo menos uma imagem.",
  "Kullanıcı bulunamadı.": "Usuário não encontrado.",
  "Yetersiz kredi. Lütfen kredi yükleyin.": "Créditos insuficientes. Recarregue seus créditos.",
  "Altyazı oluşturulamadı.": "Não foi possível gerar as legendas.",
  "Hesap bulunamadı.": "Conta não encontrada.",
  "Apple ile yeniden doğrulama gerekiyor.": "Entre com a Apple novamente para continuar.",
  "Hesap silinemedi. Lütfen tekrar dene.": "Não foi possível excluir sua conta. Tente de novo.",
  "Geçersiz görsel verisi.": "Dados de imagem inválidos.",
  "Şu anda açıklama oluşturulamadı. Lütfen tekrar dene.": "Não foi possível gerar legendas agora. Tente de novo.",
  "Geçersiz oturum.": "Sessão inválida.",
  "Oturum bulunamadı.": "Sessão não encontrada.",
  "Geçersiz geri bildirim.": "Feedback inválido.",
  "Geçersiz tercih.": "Preferência inválida.",
  "Misafir oturumu başlatılamadı.": "Não foi possível iniciar a sessão de visitante.",
  "Başlık düzenlenemedi. Lütfen tekrar deneyin.": "Não foi possível editar a legenda. Tente de novo.",
  "Geçersiz istek.": "Solicitação inválida.",
  "Davet kodu bulunamadı.": "Código de convite não encontrado.",
  "Davet kodu için önce hesap oluştur.": "Crie uma conta primeiro para usar um código de convite.",
  "Davet kodu yalnızca yeni hesaplarda kullanılabilir.": "Códigos de convite só podem ser usados em contas novas.",
  "Kendi davet kodunu kullanamazsın.": "Você não pode usar seu próprio código de convite.",
  "Zaten bir davet kodu kullandın.": "Você já usou um código de convite.",
};

/** Accept-Language → uygulamanın dillerinden biri (tr, en, es, pt). Bilinmeyen diller İngilizce. */
function langFromHeader(header) {
  const al = String(header || "").toLowerCase();
  if (!al) return "tr";
  for (const l of ["tr", "es", "pt", "en"]) if (al.startsWith(l)) return l;
  return "en";
}

/** Başlık üretiminde yapay zekâya verilen dil adları. */
const LANG_NAMES = {
  tr: "Türkçe",
  en: "English",
  es: "Español",
  pt: "Português (Brasil)",
  de: "Deutsch",
  fr: "Français",
  ar: "العربية",
  ru: "Русский",
};

/** "Başlıkların hazır" bildirimi */
function captionsReadyPush(lang) {
  switch (lang) {
    case "tr": return { title: "Başlıkların Hazır! ✨", body: "Yapay zeka harika içerikler üretti. İncelemek için dokun!" };
    case "es": return { title: "¡Tus descripciones están listas! ✨", body: "Toca para ver lo que escribimos para ti." };
    case "pt": return { title: "Suas legendas estão prontas! ✨", body: "Toque para ver o que escrevemos para você." };
    default: return { title: "Your captions are ready! ✨", body: "Tap to see what we wrote for you." };
  }
}

module.exports = { ES_ERRORS, PT_ERRORS, langFromHeader, LANG_NAMES, captionsReadyPush };
