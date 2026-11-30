
import React, { useEffect, useRef, useState } from 'react';

import {
  ActivityIndicator,
  BackHandler,
  Linking,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';


const RESIITO_URL = 'https://frontend-production-4bcd4792.up.railway.app';

const DOMINIO_RESIITO = new URL(RESIITO_URL).hostname;

export default function App() {
  const webViewRef = useRef(null);

  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(false);
  const [puedeRegresar, setPuedeRegresar] = useState(false);

  // Botón físico de regresar de Android.
  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        if (puedeRegresar) {
          webViewRef.current?.goBack();
          return true;
        }

        return false;
      }
    );

    return () => subscription.remove();
  }, [puedeRegresar]);

  // Controlar enlaces externos.
  const controlarNavegacion = (request) => {
    let url;

    try {
      url = new URL(request.url);
    } catch {
      return false;
    }

    // Enlaces telefónicos y correo.
    if (url.protocol === 'tel:' || url.protocol === 'mailto:') {
      Linking.openURL(request.url).catch(() => {});
      return false;
    }

    // Las páginas de ResiITO permanecen dentro del WebView.
    if (url.hostname === DOMINIO_RESIITO) {
      return true;
    }

    // Otros sitios se abren en el navegador externo.
    if (url.protocol === 'https:') {
      Linking.openURL(request.url).catch(() => {});
    }

    return false;
  };

  const recargar = () => {
    setError(false);
    setCargando(true);
    webViewRef.current?.reload();
  };

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.contenedor} edges={['top', 'bottom']}>
        <StatusBar
          backgroundColor="#f6f5f3"
          barStyle="dark-content"
        />

        {error ? (
          <View style={styles.error}>
            <Text style={styles.titulo}>
              No pudimos conectar con ResiITO
            </Text>

            <Text style={styles.mensaje}>
              Verifica tu conexión a Internet e inténtalo nuevamente.
            </Text>

            <Pressable style={styles.boton} onPress={recargar}>
              <Text style={styles.textoBoton}>
                Volver a intentar
              </Text>
            </Pressable>
          </View>
        ) : (
          <>
            <WebView
              ref={webViewRef}
              source={{ uri: RESIITO_URL }}
              style={styles.webview}

              javaScriptEnabled={true}
              domStorageEnabled={true}
              sharedCookiesEnabled={true}

              mixedContentMode="never"
              setSupportMultipleWindows={false}

              allowsBackForwardNavigationGestures={true}

              onLoadStart={() => {
                setCargando(true);
                setError(false);
              }}

              onLoadEnd={() => {
                setCargando(false);
              }}

              onError={() => {
                setCargando(false);
                setError(true);
              }}

              onHttpError={(event) => {
                if (event.nativeEvent.statusCode >= 500) {
                  setCargando(false);
                  setError(true);
                }
              }}

              onNavigationStateChange={(nav) => {
                setPuedeRegresar(nav.canGoBack);
              }}

              onShouldStartLoadWithRequest={controlarNavegacion}
            />

            {cargando && (
              <View style={styles.cargando}>
                <ActivityIndicator size="large" color="#7b2d5b" />
                <Text style={styles.textoCarga}>
                  Cargando ResiITO...
                </Text>
              </View>
            )}
          </>
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  contenedor: {
    flex: 1,
    backgroundColor: '#f6f5f3',
  },

  webview: {
    flex: 1,
    backgroundColor: '#f6f5f3',
  },

  cargando: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#f6f5f3',
    justifyContent: 'center',
    alignItems: 'center',
  },

  textoCarga: {
    marginTop: 12,
    color: '#7b2d5b',
    fontSize: 15,
  },

  error: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 30,
  },

  titulo: {
    fontSize: 21,
    fontWeight: 'bold',
    color: '#292524',
    textAlign: 'center',
  },

  mensaje: {
    marginTop: 12,
    fontSize: 15,
    color: '#78716c',
    textAlign: 'center',
  },

  boton: {
    marginTop: 25,
    backgroundColor: '#7b2d5b',
    paddingVertical: 13,
    paddingHorizontal: 25,
    borderRadius: 10,
  },

  textoBoton: {
    color: '#ffffff',
    fontWeight: 'bold',
  },
});
