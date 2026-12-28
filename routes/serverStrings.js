// ─── Sunucu tarafı çeviriler (İspanyolca, Portekizce, Fransızca, Rusça) ────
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

const FR_ERRORS = {
  "Çok fazla istek. Lütfen daha sonra tekrar deneyin.": "Trop de requêtes. Réessaie plus tard.",
  "E-posta ve şifre zorunludur.": "L'e-mail et le mot de passe sont obligatoires.",
  "Şifre en az 6 karakter olmalıdır.": "Le mot de passe doit contenir au moins 6 caractères.",
  "Bu e-posta adresi zaten kayıtlı.": "Cet e-mail est déjà utilisé.",
  "Sunucu hatası. Lütfen daha sonra tekrar deneyin.": "Erreur du serveur. Réessaie plus tard.",
  "E-posta veya şifre hatalı.": "E-mail ou mot de passe incorrect.",
  "Sağlayıcı veya kimlik bilgisi eksik.": "Fournisseur ou identifiants manquants.",
  "Giriş doğrulanamadı. Lütfen tekrar deneyin.": "Impossible de vérifier la connexion. Réessaie.",
  "Profil bulunamadı.": "Profil introuvable.",
  "Sunucu hatası.": "Erreur du serveur.",
  "Satın alma senkronize edilemedi.": "Impossible de synchroniser ton achat.",
  "En az bir görsel gereklidir.": "Au moins une image est requise.",
  "En az bir görsel (base64) gereklidir.": "Au moins une image est requise.",
  "Kullanıcı bulunamadı.": "Utilisateur introuvable.",
  "Yetersiz kredi. Lütfen kredi yükleyin.": "Crédits insuffisants. Recharge tes crédits.",
  "Altyazı oluşturulamadı.": "Impossible de générer les légendes.",
  "Hesap bulunamadı.": "Compte introuvable.",
  "Apple ile yeniden doğrulama gerekiyor.": "Reconnecte-toi avec Apple pour continuer.",
  "Hesap silinemedi. Lütfen tekrar dene.": "Impossible de supprimer ton compte. Réessaie.",
  "Geçersiz görsel verisi.": "Données d'image invalides.",
  "Şu anda açıklama oluşturulamadı. Lütfen tekrar dene.": "Impossible de générer des légendes pour le moment. Réessaie.",
  "Geçersiz oturum.": "Session invalide.",
  "Oturum bulunamadı.": "Session introuvable.",
  "Geçersiz geri bildirim.": "Avis invalide.",
  "Geçersiz tercih.": "Préférence invalide.",
  "Misafir oturumu başlatılamadı.": "Impossible de démarrer la session invité.",
  "Başlık düzenlenemedi. Lütfen tekrar deneyin.": "Impossible de modifier la légende. Réessaie.",
  "Geçersiz istek.": "Requête invalide.",
  "Davet kodu bulunamadı.": "Code d'invitation introuvable.",
  "Davet kodu için önce hesap oluştur.": "Crée d'abord un compte pour utiliser un code d'invitation.",
  "Davet kodu yalnızca yeni hesaplarda kullanılabilir.": "Les codes d'invitation ne sont valables que pour les nouveaux comptes.",
  "Kendi davet kodunu kullanamazsın.": "Tu ne peux pas utiliser ton propre code d'invitation.",
  "Zaten bir davet kodu kullandın.": "Tu as déjà utilisé un code d'invitation.",
};

const RU_ERRORS = {
  "Çok fazla istek. Lütfen daha sonra tekrar deneyin.": "Слишком много запросов. Попробуйте позже.",
  "E-posta ve şifre zorunludur.": "Укажите эл. почту и пароль.",
  "Şifre en az 6 karakter olmalıdır.": "Пароль должен содержать не менее 6 символов.",
  "Bu e-posta adresi zaten kayıtlı.": "Эта эл. почта уже зарегистрирована.",
  "Sunucu hatası. Lütfen daha sonra tekrar deneyin.": "Ошибка сервера. Попробуйте позже.",
  "E-posta veya şifre hatalı.": "Неверная эл. почта или пароль.",
  "Sağlayıcı veya kimlik bilgisi eksik.": "Не указан провайдер или данные для входа.",
  "Giriş doğrulanamadı. Lütfen tekrar deneyin.": "Не удалось подтвердить вход. Попробуйте снова.",
  "Profil bulunamadı.": "Профиль не найден.",
  "Sunucu hatası.": "Ошибка сервера.",
  "Satın alma senkronize edilemedi.": "Не удалось синхронизировать покупку.",
  "En az bir görsel gereklidir.": "Нужно хотя бы одно изображение.",
  "En az bir görsel (base64) gereklidir.": "Нужно хотя бы одно изображение.",
  "Kullanıcı bulunamadı.": "Пользователь не найден.",
  "Yetersiz kredi. Lütfen kredi yükleyin.": "Недостаточно кредитов. Пополните баланс.",
  "Altyazı oluşturulamadı.": "Не удалось создать подписи.",
  "Hesap bulunamadı.": "Аккаунт не найден.",
  "Apple ile yeniden doğrulama gerekiyor.": "Чтобы продолжить, снова войдите через Apple.",
  "Hesap silinemedi. Lütfen tekrar dene.": "Не удалось удалить аккаунт. Попробуйте снова.",
  "Geçersiz görsel verisi.": "Неверные данные изображения.",
  "Şu anda açıklama oluşturulamadı. Lütfen tekrar dene.": "Сейчас не удалось создать подписи. Попробуйте снова.",
  "Geçersiz oturum.": "Недействительная сессия.",
  "Oturum bulunamadı.": "Сессия не найдена.",
  "Geçersiz geri bildirim.": "Недопустимый отзыв.",
  "Geçersiz tercih.": "Недопустимая настройка.",
  "Misafir oturumu başlatılamadı.": "Не удалось начать гостевую сессию.",
  "Başlık düzenlenemedi. Lütfen tekrar deneyin.": "Не удалось изменить подпись. Попробуйте снова.",
  "Geçersiz istek.": "Недопустимый запрос.",
  "Davet kodu bulunamadı.": "Код приглашения не найден.",
  "Davet kodu için önce hesap oluştur.": "Чтобы использовать код приглашения, сначала создайте аккаунт.",
  "Davet kodu yalnızca yeni hesaplarda kullanılabilir.": "Коды приглашения можно использовать только в новых аккаунтах.",
  "Kendi davet kodunu kullanamazsın.": "Нельзя использовать собственный код приглашения.",
  "Zaten bir davet kodu kullandın.": "Вы уже использовали код приглашения.",
};

/** Accept-Language → uygulamanın dillerinden biri (tr, en, es, pt, fr, ru). Bilinmeyen diller İngilizce. */
function langFromHeader(header) {
  const al = String(header || "").toLowerCase();
  if (!al) return "tr";
  for (const l of ["tr", "es", "pt", "fr", "ru", "en"]) if (al.startsWith(l)) return l;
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
    case "fr": return { title: "Tes légendes sont prêtes ! ✨", body: "Touche pour voir ce qu'on a écrit pour toi." };
    case "ru": return { title: "Ваши подписи готовы! ✨", body: "Нажмите, чтобы посмотреть, что мы написали." };
    default: return { title: "Your captions are ready! ✨", body: "Tap to see what we wrote for you." };
  }
}

module.exports = { ES_ERRORS, PT_ERRORS, FR_ERRORS, RU_ERRORS, langFromHeader, LANG_NAMES, captionsReadyPush };
