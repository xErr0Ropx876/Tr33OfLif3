package com.example.data.sync

import android.content.Context
import android.util.Log
import androidx.credentials.CredentialManager
import androidx.credentials.GetCredentialRequest
import com.example.R
import com.google.android.gms.tasks.Task
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.firebase.Firebase
import com.google.firebase.appcheck.FirebaseAppCheck
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.auth.GoogleAuthProvider
import com.google.firebase.auth.auth
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException

interface TokenProvider {
    suspend fun getBearerToken(forceRefresh: Boolean = false): String?
    suspend fun getAppCheckToken(): String?
    fun currentUserIdentifier(): String?
}

/**
 * Firebase Auth + Credential Manager Google Sign-In helper.
 * Anonymous authentication is strictly prohibited and never used here.
 */
class AuthTokenProvider : TokenProvider {

    override suspend fun getBearerToken(forceRefresh: Boolean): String? {
        return try {
            val user = Firebase.auth.currentUser ?: return null
            user.getIdToken(forceRefresh).awaitTaskResult().token
        } catch (e: Exception) {
            Log.w(TAG, "Unable to read Firebase ID token: ${e.message}")
            null
        }
    }

    override suspend fun getAppCheckToken(): String? {
        return try {
            FirebaseAppCheck.getInstance().getAppCheckToken(false).awaitTaskResult().token
        } catch (_: Exception) {
            null
        }
    }

    override fun currentUserIdentifier(): String? {
        return try {
            val user = Firebase.auth.currentUser
            user?.email ?: user?.displayName ?: user?.uid
        } catch (_: Exception) {
            null
        }
    }

    suspend fun signInWithGoogle(activityContext: Context): Result<FirebaseUser> {
        return try {
            val webClientId = activityContext.getString(R.string.default_web_client_id)
            val option = GetSignInWithGoogleOption.Builder(webClientId).build()
            val request = GetCredentialRequest.Builder()
                .addCredentialOption(option)
                .build()

            val credentialManager = CredentialManager.create(activityContext)
            val result = credentialManager.getCredential(
                request = request,
                context = activityContext
            )

            val googleIdCredential = GoogleIdTokenCredential.createFrom(result.credential.data)
            val authCredential = GoogleAuthProvider.getCredential(googleIdCredential.idToken, null)
            val authResult = Firebase.auth.signInWithCredential(authCredential).awaitTaskResult()
            val user = authResult.user
                ?: return Result.failure(IllegalStateException("Google Sign-In completed without a Firebase user."))
            Result.success(user)
        } catch (e: Exception) {
            Log.w(TAG, "Google Sign-In failed: ${e.message}")
            Result.failure(e)
        }
    }

    fun signOut() {
        try {
            Firebase.auth.signOut()
        } catch (_: Exception) {
        }
    }

    companion object {
        private const val TAG = "AuthTokenProvider"
    }
}

internal suspend fun <T> Task<T>.awaitTaskResult(): T = suspendCancellableCoroutine { cont ->
    addOnSuccessListener { result ->
        if (cont.isActive) cont.resume(result)
    }
    addOnFailureListener { exc ->
        if (cont.isActive) cont.resumeWithException(exc)
    }
    addOnCanceledListener {
        if (cont.isActive) cont.cancel()
    }
}
