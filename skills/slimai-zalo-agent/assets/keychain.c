#include <Security/Security.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <stdio.h>
int main(int argc, char **argv) {
 const char *service="vn.slimai.zalo-agent.v1", *account="credential-encryption-key";
 UInt32 len=0; void *data=NULL;
 OSStatus s=SecKeychainFindGenericPassword(NULL,(UInt32)strlen(service),service,(UInt32)strlen(account),account,&len,&data,NULL);
 if(s==errSecSuccess && len==32){int ok=write(1,data,len)==len; SecKeychainItemFreeContent(NULL,data);return ok?0:2;}
 if(s==errSecItemNotFound && argc>1 && strcmp(argv[1],"create")==0){
  unsigned char key[32];arc4random_buf(key,32);
  s=SecKeychainAddGenericPassword(NULL,(UInt32)strlen(service),service,(UInt32)strlen(account),account,32,key,NULL);
  if(s==errSecSuccess){int ok=write(1,key,32)==32;memset(key,0,32);return ok?0:2;}
  memset(key,0,32);
 }
 return 1;
}
