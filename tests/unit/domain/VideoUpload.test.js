'use strict';

const VideoUpload = require('../../../src/domain/entities/VideoUpload');
const { ValidationError } = require('../../../src/domain/errors/DomainError');

describe('VideoUpload', () => {
  it('sanitiza el nombre de archivo (tildes, espacios y rutas)', () => {
    const upload = new VideoUpload({ fileName: 'C:\\videos\\Mi vídeo final!!.mp4', contentType: 'video/mp4' });
    expect(upload.fileName).toBe('Mi-video-final-.mp4');
  });

  it('construye el blobName con el usuario o "anonymous"', () => {
    const anon = new VideoUpload({ fileName: 'a.mp4', contentType: 'video/mp4' });
    const withUser = new VideoUpload({ fileName: 'a.mp4', contentType: 'video/webm', userId: 'usr/../123' });
    expect(anon.buildBlobName(1000)).toBe('anonymous/1000-a.mp4');
    expect(withUser.buildBlobName(1000)).toBe('usr123/1000-a.mp4');
  });

  it.each([
    [{ contentType: 'video/mp4' }, 'INVALID_FILE_NAME'],
    [{ fileName: 123, contentType: 'video/mp4' }, 'INVALID_FILE_NAME'],
    [{ fileName: '...', contentType: 'video/mp4' }, 'INVALID_FILE_NAME'],
    [{ fileName: 'a.avi', contentType: 'video/x-msvideo' }, 'INVALID_CONTENT_TYPE'],
  ])('rechaza la entrada %j', (input, code) => {
    expect(() => new VideoUpload(input)).toThrow(ValidationError);
    try {
      new VideoUpload(input);
    } catch (error) {
      expect(error.code).toBe(code);
    }
  });
});
