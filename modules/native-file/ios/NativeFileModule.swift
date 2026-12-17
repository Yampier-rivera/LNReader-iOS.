import ExpoModulesCore
import Foundation

public class NativeFileModule: Module {
  private static func localURL(_ path: String) -> URL {
    if let url = URL(string: path), url.isFileURL {
      return url
    }
    return URL(fileURLWithPath: path)
  }

  public func definition() -> ModuleDefinition {
    Name("NativeFile")

    Function("writeFile") { (path: String, content: String) in
      try content.write(toFile: Self.localURL(path).path, atomically: true, encoding: .utf8)
    }

    Function("readFile") { (path: String) in
      try String(contentsOfFile: Self.localURL(path).path, encoding: .utf8)
    }

    Function("copyFile") { (sourcePath: String, destPath: String) in
      let source = Self.localURL(sourcePath)
      let destination = Self.localURL(destPath)
      let fm = FileManager.default
      if fm.fileExists(atPath: destination.path) {
        let staging = destination.deletingLastPathComponent().appendingPathComponent(".lnreader-\(UUID().uuidString).tmp")
        defer { try? fm.removeItem(at: staging) }
        try fm.copyItem(at: source, to: staging)
        _ = try fm.replaceItemAt(destination, withItemAt: staging)
      } else {
        try fm.copyItem(at: source, to: destination)
      }
    }

    AsyncFunction("copyFileToDirectory") { (sourcePath: String, directoryUri: String, fileName: String, mimeType: String, replace: Bool) -> [String: Any] in
      _ = mimeType
      guard !fileName.isEmpty,
            fileName != ".",
            fileName != "..",
            !fileName.contains("/"),
            !fileName.contains("\\") else {
        throw NSError(
          domain: "NativeFile",
          code: 1,
          userInfo: [NSLocalizedDescriptionKey: "Invalid destination file name"]
        )
      }

      let fileManager = FileManager.default
      let directoryURL: URL
      if let parsedURL = URL(string: directoryUri), parsedURL.isFileURL {
        directoryURL = parsedURL
      } else {
        directoryURL = URL(fileURLWithPath: directoryUri, isDirectory: true)
      }
      let sourceURL = Self.localURL(sourcePath)
      let destinationURL = directoryURL.appendingPathComponent(fileName)
      let stagingURL = directoryURL.appendingPathComponent(".\(fileName).\(UUID().uuidString).tmp")

      guard fileManager.fileExists(atPath: directoryURL.path) else {
        throw NSError(
          domain: "NativeFile",
          code: 2,
          userInfo: [NSLocalizedDescriptionKey: "Destination directory does not exist"]
        )
      }
      if fileManager.fileExists(atPath: destinationURL.path) && !replace {
        throw CocoaError(.fileWriteFileExists)
      }

      defer { try? fileManager.removeItem(at: stagingURL) }
      try fileManager.copyItem(at: sourceURL, to: stagingURL)
      let attributes = try fileManager.attributesOfItem(atPath: stagingURL.path)
      let copiedSize = (attributes[.size] as? NSNumber)?.int64Value ?? 0

      if fileManager.fileExists(atPath: destinationURL.path) {
        _ = try fileManager.replaceItemAt(destinationURL, withItemAt: stagingURL)
      } else {
        try fileManager.moveItem(at: stagingURL, to: destinationURL)
      }
      return ["uri": destinationURL.absoluteString, "size": copiedSize]
    }

    Function("moveFile") { (sourcePath: String, destPath: String) in
      try FileManager.default.moveItem(atPath: Self.localURL(sourcePath).path, toPath: Self.localURL(destPath).path)
    }

    Function("exists") { (filePath: String) in
      FileManager.default.fileExists(atPath: Self.localURL(filePath).path)
    }

    Function("mkdir") { (filePath: String) in
      try FileManager.default.createDirectory(atPath: Self.localURL(filePath).path, withIntermediateDirectories: true, attributes: nil)
    }

    Function("unlink") { (filePath: String) in
      try FileManager.default.removeItem(atPath: Self.localURL(filePath).path)
    }

    Function("readDir") { (dirPath: String) -> [[String: Any]] in
      let localPath = Self.localURL(dirPath).path
      let contents = try FileManager.default.contentsOfDirectory(atPath: localPath)
      return contents.map { fileName in
        let path = (localPath as NSString).appendingPathComponent(fileName)
        var isDirectory: ObjCBool = false
        FileManager.default.fileExists(atPath: path, isDirectory: &isDirectory)
        return [
          "name": fileName,
          "path": path,
          "isDirectory": isDirectory.boolValue
        ]
      }
    }

    AsyncFunction("downloadFile") { (url: String, destPath: String, method: String, headers: [String: String], body: String?, promise: Promise) in
      guard let remoteURL = URL(string: url),
            let scheme = remoteURL.scheme?.lowercased(),
            ["https", "http"].contains(scheme),
            remoteURL.host != nil else {
        promise.reject("INVALID_URL", "Expected an HTTP or HTTPS URL")
        return
      }
      var request = URLRequest(url: remoteURL)
      request.httpMethod = method.uppercased()
      request.timeoutInterval = 60
      for (name, value) in headers {
        request.setValue(value, forHTTPHeaderField: name)
      }
      if let body {
        request.httpBody = Data(body.utf8)
      }

      let destination = Self.localURL(destPath)
      URLSession.shared.downloadTask(with: request) { temporaryURL, response, error in
        if let error {
          promise.reject("DOWNLOAD_FAILED", error.localizedDescription)
          return
        }
        guard let http = response as? HTTPURLResponse,
              (200..<300).contains(http.statusCode),
              let temporaryURL else {
          let status = (response as? HTTPURLResponse)?.statusCode ?? 0
          promise.reject("HTTP_ERROR", "HTTP status \(status)")
          return
        }

        let fm = FileManager.default
        let parent = destination.deletingLastPathComponent()
        let staging = parent.appendingPathComponent(".lnreader-\(UUID().uuidString).tmp")
        defer { try? fm.removeItem(at: staging) }
        do {
          try fm.createDirectory(at: parent, withIntermediateDirectories: true)
          // URLSession owns temporaryURL and deletes it when the callback returns.
          try fm.copyItem(at: temporaryURL, to: staging)
          if fm.fileExists(atPath: destination.path) {
            _ = try fm.replaceItemAt(destination, withItemAt: staging)
          } else {
            try fm.moveItem(at: staging, to: destination)
          }
          promise.resolve(nil)
        } catch {
          promise.reject("WRITE_FAILED", error.localizedDescription)
        }
      }.resume()
    }

    AsyncFunction("fileSize") { (path: String) -> Int64 in
      let attrs = try FileManager.default.attributesOfItem(atPath: Self.localURL(path).path)
      return (attrs[.size] as? NSNumber)?.int64Value ?? 0
    }

    Constant("DocumentDirectoryPath") {
      let paths = NSSearchPathForDirectoriesInDomains(.documentDirectory, .userDomainMask, true)
      return paths.first ?? ""
    }

    Constant("ExternalDirectoryPath") {
      let paths = NSSearchPathForDirectoriesInDomains(.documentDirectory, .userDomainMask, true)
      return paths.first ?? ""
    }

    Constant("ExternalCachesDirectoryPath") {
      let paths = NSSearchPathForDirectoriesInDomains(.cachesDirectory, .userDomainMask, true)
      return paths.first ?? ""
    }
  }
}
